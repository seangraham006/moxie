from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.config import get_settings
from app.deps import CurrentUser, DbSession
from app.models import RefreshToken, User, WidgetToken
from app.schemas import Credentials, RefreshRequest, TokenPair, UserOut
from app.security import (
    DUMMY_HASH,
    create_access_token,
    hash_password,
    hash_refresh_token,
    new_refresh_token,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])


def _invalid_credentials() -> HTTPException:
    return HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password")


def _invalid_refresh() -> HTTPException:
    return HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid refresh token")


def _issue_tokens(db: DbSession, user: User) -> TokenPair:
    settings = get_settings()
    token, token_hash = new_refresh_token()
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=token_hash,
            expires_at=datetime.now(timezone.utc) + timedelta(days=settings.refresh_token_days),
        )
    )
    db.commit()
    return TokenPair(
        access_token=create_access_token(user.id),
        refresh_token=token,
        expires_in=settings.access_token_minutes * 60,
    )


@router.post("/register", response_model=TokenPair, status_code=status.HTTP_201_CREATED)
def register(body: Credentials, db: DbSession) -> TokenPair:
    user = User(email=body.email, password_hash=hash_password(body.password))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered") from None
    return _issue_tokens(db, user)


@router.post("/login", response_model=TokenPair)
def login(body: Credentials, db: DbSession) -> TokenPair:
    user = db.scalar(select(User).where(User.email == body.email))
    valid = verify_password(user.password_hash if user else DUMMY_HASH, body.password)
    if user is None or not valid:
        raise _invalid_credentials()
    return _issue_tokens(db, user)


def _as_utc(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


@router.post("/refresh", response_model=TokenPair)
def refresh(body: RefreshRequest, db: DbSession) -> TokenPair:
    stored = db.scalar(
        select(RefreshToken)
        .where(RefreshToken.token_hash == hash_refresh_token(body.refresh_token))
        .with_for_update()
    )
    if stored is None:
        raise _invalid_refresh()
    now = datetime.now(timezone.utc)
    if stored.revoked_at is not None:
        # Reuse of a rotated token suggests theft: revoke all of the user's tokens,
        # including the widget tokens held by home-screen widgets.
        for token in db.scalars(
            select(RefreshToken).where(
                RefreshToken.user_id == stored.user_id, RefreshToken.revoked_at.is_(None)
            )
        ):
            token.revoked_at = now
        for widget_token in db.scalars(
            select(WidgetToken).where(
                WidgetToken.user_id == stored.user_id, WidgetToken.revoked_at.is_(None)
            )
        ):
            widget_token.revoked_at = now
        db.commit()
        raise _invalid_refresh()
    if _as_utc(stored.expires_at) <= now:
        raise _invalid_refresh()
    user = db.get(User, stored.user_id)
    if user is None:
        raise _invalid_refresh()
    stored.revoked_at = now
    return _issue_tokens(db, user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(body: RefreshRequest, db: DbSession) -> None:
    stored = db.scalar(
        select(RefreshToken).where(
            RefreshToken.token_hash == hash_refresh_token(body.refresh_token)
        )
    )
    if stored is not None and stored.revoked_at is None:
        stored.revoked_at = datetime.now(timezone.utc)
        db.commit()


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser) -> User:
    return user
