from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.security import AuthenticatedUser
from app.db.session import get_db
from app.schemas.common import ApiResponse
from app.schemas.gamification import LeaderboardEntryOut
from app.services.gamification_service import get_leaderboard

router = APIRouter(prefix="/leaderboard", tags=["Leaderboard"])


@router.get("", response_model=ApiResponse[list[LeaderboardEntryOut]])
def read_leaderboard(
    limit: int = Query(default=25, ge=1, le=100),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[list[LeaderboardEntryOut]]:
    _ = current_user
    return ApiResponse(data=get_leaderboard(db, limit=limit))
