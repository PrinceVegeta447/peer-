from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.security import AuthenticatedUser
from app.db.session import get_db
from app.schemas.common import ApiResponse
from app.schemas.messaging import ConversationOut, MessageCreateIn, MessageOut
from app.services.messaging_service import (
    get_or_create_conversation,
    list_conversations,
    list_messages,
    send_message,
)
from app.services.profile_service import ensure_user_and_profile

router = APIRouter(prefix="/conversations", tags=["Messaging"])


@router.get("", response_model=ApiResponse[list[ConversationOut]])
def get_conversations(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[list[ConversationOut]]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(data=list_conversations(db, current_user.user_id))


@router.post("/with/{peer_id}", response_model=ApiResponse[ConversationOut])
def open_conversation_with_peer(
    peer_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[ConversationOut]:
    ensure_user_and_profile(db, current_user)
    return ApiResponse(data=get_or_create_conversation(db, current_user.user_id, peer_id))


@router.get("/{conversation_id}/messages", response_model=ApiResponse[list[MessageOut]])
def get_messages(
    conversation_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[list[MessageOut]]:
    return ApiResponse(data=list_messages(db, current_user.user_id, conversation_id))


@router.post(
    "/{conversation_id}/messages",
    response_model=ApiResponse[MessageOut],
    status_code=status.HTTP_201_CREATED,
)
def post_message(
    conversation_id: UUID,
    payload: MessageCreateIn,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[MessageOut]:
    msg = send_message(db, current_user.user_id, conversation_id, payload)
    return ApiResponse(data=msg)
