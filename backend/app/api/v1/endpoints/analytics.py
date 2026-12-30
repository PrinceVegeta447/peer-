from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.security import AuthenticatedUser
from app.db.session import get_db
from app.schemas.common import ApiResponse
from app.schemas.gamification import DashboardAnalyticsOut
from app.services.gamification_service import get_dashboard_analytics
from app.services.profile_service import ensure_user_and_profile

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/dashboard", response_model=ApiResponse[DashboardAnalyticsOut])
def read_dashboard_analytics(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[DashboardAnalyticsOut]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(data=get_dashboard_analytics(db, current_user.user_id))
