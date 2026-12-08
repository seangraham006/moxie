from datetime import datetime, timezone
from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models import User, WidgetToken
from app.security import decode_access_token, hash_refresh_token

bearer = HTTPBearer(auto_error=False)

DbSession = Annotated[Session, Depends(get_db)]


def get_current_user(
    db: DbSession,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> User:
    user_id = decode_access_token(credentials.credentials) if credentials else None
    user = db.get(User, user_id) if user_id else None
    if user is None:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def get_user_or_widget(
    db: DbSession,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> User:
    """Accepts a normal access token or a widget token (creating check-ins and activity logs only)."""
    user = None
    if credentials:
        user_id = decode_access_token(credentials.credentials)
        if user_id:
            user = db.get(User, user_id)
        else:
            token = db.scalar(
                select(WidgetToken).where(
                    WidgetToken.token_hash == hash_refresh_token(credentials.credentials),
                    WidgetToken.revoked_at.is_(None),
                )
            )
            if token:
                token.last_used_at = datetime.now(timezone.utc)
                user = db.get(User, token.user_id)
    if user is None:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


UserOrWidget = Annotated[User, Depends(get_user_or_widget)]


def _require_consent(user: User) -> User:
    if not get_settings().email_allowed(user.email):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Your access to Moxie has ended. You can still download or delete your data in Settings.",
        )
    if user.health_consent_at is None:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Agree to Moxie storing your mood, energy and activity data first (open the app)",
        )
    return user


def get_consented_user(user: CurrentUser) -> User:
    return _require_consent(user)


def get_consented_user_or_widget(user: UserOrWidget) -> User:
    return _require_consent(user)


# For adding or changing health data (check-ins and activity logs): GDPR article 9 needs the
# user's explicit consent first, and the user must still be on the allowlist (ALLOWED_EMAILS).
# Reading, exporting and deleting stay open, so users keep their rights.
ConsentedUser = Annotated[User, Depends(get_consented_user)]
ConsentedUserOrWidget = Annotated[User, Depends(get_consented_user_or_widget)]
