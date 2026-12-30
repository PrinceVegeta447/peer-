from fastapi import APIRouter

from app.api.v1.endpoints import (
    auth,
    connections,
    matches,
    messaging,
    notifications,
    profiles,
    sessions,
    skills,
    users,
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
