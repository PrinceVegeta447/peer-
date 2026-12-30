import logging
from dataclasses import dataclass
from typing import Any
from uuid import UUID

import jwt
from fastapi import status
from jwt import InvalidTokenError, PyJWKClient

from app.core.config import Settings, get_settings
from app.core.exceptions import AppError

logger = logging.getLogger("peerloop.security")

_jwks_client_cache: dict[str, PyJWKClient] = {}


@dataclass(frozen=True)
class AuthenticatedUser:
    """Verified identity extracted strictly from a validated Supabase JWT."""

    user_id: UUID
    email: str | None
    role: str
    full_name: str | None
    email_verified: bool
    raw_claims: dict[str, Any]


def _get_jwks_client(jwks_url: str) -> PyJWKClient:
    if jwks_url not in _jwks_client_cache:
        _jwks_client_cache[jwks_url] = PyJWKClient(jwks_url, cache_keys=True, lifespan=3600)
    return _jwks_client_cache[jwks_url]


def decode_supabase_jwt(token: str, settings: Settings | None = None) -> dict[str, Any]:
    """
    Verify and decode a Supabase access token server-side.

    Strategy:
    1. If the token header algorithm is asymmetric (RS256/ES256/etc.) and JWKS URL is set,
       verify via cached Supabase JWKS endpoint.
    2. If the token header algorithm is HS256 and SUPABASE_JWT_SECRET is set,
       verify with the configured secret.
    3. Never accept unsigned tokens or unverified claims.
    """
    cfg = settings or get_settings()

    if not cfg.is_auth_configured:
        raise AppError(
            message="Authentication verification is not configured on the server. Set SUPABASE_URL or SUPABASE_JWT_SECRET.",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            code="AUTH_NOT_CONFIGURED",
        )

    try:
        header = jwt.get_unverified_header(token)
        alg = str(header.get("alg", "")).upper()
    except InvalidTokenError as exc:
        raise AppError(
            message="Malformed authentication token.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="INVALID_TOKEN",
        ) from exc

    if not alg or alg == "NONE":
        raise AppError(
            message="Unsupported token signing algorithm.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="INVALID_TOKEN_ALG",
        )

    decode_options = {"require": ["sub", "exp"]}
    decode_kwargs: dict[str, Any] = {
        "options": decode_options,
        "leeway": max(0, cfg.SUPABASE_JWT_LEEWAY_SECONDS),
    }
    if cfg.SUPABASE_JWT_AUDIENCE:
        decode_kwargs["audience"] = cfg.SUPABASE_JWT_AUDIENCE
    if cfg.resolved_issuer:
        decode_kwargs["issuer"] = cfg.resolved_issuer

    try:
        if alg == "HS256":
            if not cfg.SUPABASE_JWT_SECRET:
                raise AppError(
                    message="HS256 token received but SUPABASE_JWT_SECRET is not configured.",
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    code="TOKEN_ALG_NOT_SUPPORTED",
                )
            return jwt.decode(
                token,
                cfg.SUPABASE_JWT_SECRET,
                algorithms=["HS256"],
                **decode_kwargs,
            )

        if alg in {"RS256", "ES256", "PS256"}:
            if not cfg.resolved_jwks_url:
                raise AppError(
                    message="Asymmetric token received but SUPABASE_JWKS_URL is not configured.",
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    code="JWKS_NOT_CONFIGURED",
                )
            jwks_client = _get_jwks_client(cfg.resolved_jwks_url)
            signing_key = jwks_client.get_signing_key_from_jwt(token)
            return jwt.decode(
                token,
                signing_key.key,
                algorithms=[alg],
                **decode_kwargs,
            )

        raise AppError(
            message="Unsupported token signing algorithm.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="INVALID_TOKEN_ALG",
        )
    except AppError:
        raise
    except jwt.ExpiredSignatureError as exc:
        raise AppError(
            message="Your session has expired. Please sign in again.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="TOKEN_EXPIRED",
        ) from exc
    except InvalidTokenError as exc:
        logger.warning("JWT verification failed: %s", exc.__class__.__name__)
        raise AppError(
            message="Invalid authentication token.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="INVALID_TOKEN",
        ) from exc
    except Exception as exc:
        logger.error("Unexpected error while fetching signing key: %s", exc.__class__.__name__)
        raise AppError(
            message="Unable to verify authentication token right now.",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            code="AUTH_VERIFICATION_UNAVAILABLE",
        ) from exc


def build_authenticated_user(claims: dict[str, Any]) -> AuthenticatedUser:
    sub = claims.get("sub")
    try:
        user_id = UUID(str(sub))
    except (ValueError, TypeError) as exc:
        raise AppError(
            message="Authentication token contains an invalid user identifier.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="INVALID_TOKEN_SUBJECT",
        ) from exc

    user_meta = claims.get("user_metadata") or {}
    full_name = user_meta.get("full_name") or user_meta.get("name")
    email_verified = bool(
        claims.get("email_verified")
        or user_meta.get("email_verified")
        or claims.get("email_confirmed_at")
    )

    return AuthenticatedUser(
        user_id=user_id,
        email=claims.get("email"),
        role=str(claims.get("role", "authenticated")),
        full_name=full_name,
        email_verified=email_verified,
        raw_claims=claims,
    )
