from typing import Generic, TypeVar

from pydantic import BaseModel

T = TypeVar("T")


class ApiResponse(BaseModel, Generic[T]):
    """Consistent success envelope for PeerLoop REST API responses."""

    success: bool = True
    data: T
    message: str | None = None


class HealthData(BaseModel):
    status: str
    service: str
    version: str
    environment: str
    database: str
    auth_verification_configured: bool
