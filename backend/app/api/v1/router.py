from fastapi import APIRouter

from app.api.v1.endpoints import (
    analytics,
    auth,
    circles,
    connections,
    endorsements,
    leaderboard,
    matches,
    messaging,
    notifications,
    profiles,
    reviews,
    sessions,
    skills,
    users,
    v4,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(profiles.router)
api_router.include_router(skills.router)
api_router.include_router(matches.router)
api_router.include_router(users.router)
api_router.include_router(connections.router)
api_router.include_router(sessions.router)
api_router.include_router(messaging.router)
api_router.include_router(notifications.router)
api_router.include_router(reviews.router)
api_router.include_router(leaderboard.router)
api_router.include_router(analytics.router)
api_router.include_router(endorsements.router)
api_router.include_router(circles.router)
api_router.include_router(v4.router)
