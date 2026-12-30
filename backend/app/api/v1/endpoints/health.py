from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.db.session import check_database_status
from app.schemas.common import ApiResponse, HealthData

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=ApiResponse[HealthData])
def health_check(settings: Settings = Depends(get_settings)) -> ApiResponse[HealthData]:
    """Check API liveness and honest configuration status for database and auth."""
    db_status = check_database_status()
    overall_status = "ok" if db_status != "unreachable" else "degraded"

    return ApiResponse(
        data=HealthData(
            status=overall_status,
            service=settings.PROJECT_NAME,
            version=settings.VERSION,
            environment=settings.ENVIRONMENT,
            database=db_status,
            auth_verification_configured=settings.is_auth_configured,
        )
    )
