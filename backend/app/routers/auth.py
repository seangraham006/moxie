from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from app.config import get_settings
from app.deps import CurrentUser, DbSession
from app.models import ActivityLog, ActivityType, CheckIn, RefreshToken, User, WidgetToken
from app.google import GoogleTokenError, verify_google_id_token
from app.schemas import Credentials, GoogleSignIn, RefreshRequest, TokenPair, UserOut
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
    # Google-only accounts have no password; still hash so timing doesn't reveal them.
    stored_hash = user.password_hash if user and user.password_hash else DUMMY_HASH
    valid = verify_password(stored_hash, body.password)
    if user is None or user.password_hash is None or not valid:
        raise _invalid_credentials()
    return _issue_tokens(db, user)


@router.post("/google", response_model=TokenPair)
def google_sign_in(body: GoogleSignIn, db: DbSession) -> TokenPair:
    """Signs in with a Google ID token, creating the account or linking it by verified email."""
    try:
        claims = verify_google_id_token(body.id_token)
    except GoogleTokenError as error:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, str(error)) from None
    sub, email = str(claims["sub"]), str(claims["email"]).lower()

    user = db.scalar(select(User).where(User.google_sub == sub))
    if user is None:
        user = db.scalar(select(User).where(User.email == email))
        if user is not None and user.google_sub not in (None, sub):
            raise HTTPException(
                status.HTTP_409_CONFLICT, "This email is linked to a different Google account"
            )
        if user is None:
            user = User(email=email, password_hash=None, google_sub=sub)
            db.add(user)
        else:
            # Google has verified this address, so it is safe to link to the existing account.
            user.google_sub = sub
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise HTTPException(status.HTTP_409_CONFLICT, "Could not link this Google account") from None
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


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(user: CurrentUser, db: DbSession) -> None:
    """Deletes the account and everything in it, at once and for good.

    The foreign keys cascade too; deleting each table explicitly doesn't rely on that (SQLite
    only enforces them when asked). Widget tokens can't reach this: CurrentUser takes access
    tokens only, and the user's widget tokens are deleted with the account.
    """
    for model in (ActivityLog, CheckIn, ActivityType, WidgetToken, RefreshToken):
        db.execute(delete(model).where(model.user_id == user.id))
    db.delete(user)
    db.commit()
