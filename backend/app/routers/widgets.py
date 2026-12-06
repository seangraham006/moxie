import secrets
import uuid

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.deps import CurrentUser, DbSession
from app.models import WidgetToken, utcnow
from app.schemas_tracking import WidgetTokenCreated, WidgetTokenOut
from app.security import hash_refresh_token

router = APIRouter(prefix="/widget-tokens", tags=["widgets"])


@router.post("", response_model=WidgetTokenCreated, status_code=status.HTTP_201_CREATED)
def create_widget_token(db: DbSession, user: CurrentUser) -> WidgetTokenCreated:
    token = "mxw_" + secrets.token_urlsafe(32)
    item = WidgetToken(user_id=user.id, token_hash=hash_refresh_token(token))
    db.add(item)
    db.commit()
    return WidgetTokenCreated(id=item.id, token=token)


@router.get("", response_model=list[WidgetTokenOut])
def list_widget_tokens(db: DbSession, user: CurrentUser) -> list[WidgetToken]:
    return list(
        db.scalars(
            select(WidgetToken)
            .where(WidgetToken.user_id == user.id, WidgetToken.revoked_at.is_(None))
            .order_by(WidgetToken.created_at.desc())
        )
    )


@router.delete("/{token_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_widget_token(token_id: uuid.UUID, db: DbSession, user: CurrentUser) -> None:
    item = db.scalar(
        select(WidgetToken).where(WidgetToken.id == token_id, WidgetToken.user_id == user.id)
    )
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Token not found")
    item.revoked_at = item.revoked_at or utcnow()
    db.commit()
