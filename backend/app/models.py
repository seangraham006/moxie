import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    SmallInteger,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(320), unique=True, index=True)
    # None for accounts that only ever sign in with Google.
    password_hash: Mapped[str | None] = mapped_column(String(255), default=None)
    # Google's stable account id ("sub"), set once the account has signed in with Google.
    google_sub: Mapped[str | None] = mapped_column(String(255), unique=True, default=None)
    # When the user gave explicit consent to storing their mood, energy and activity data
    # (health data under GDPR). None: not given, so no check-ins or activity logs are accepted.
    health_consent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)
    # Which wording of the consent screen they agreed to (see CURRENT_CONSENT_VERSION in
    # app/schemas.py); health_consent_at is when they agreed to that one.
    health_consent_version: Mapped[int | None] = mapped_column(default=None)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class RefreshToken(Base):
    """Opaque rotating refresh token; only a SHA-256 hash is stored."""

    __tablename__ = "refresh_tokens"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CheckIn(Base):
    __tablename__ = "check_ins"
    __table_args__ = (
        CheckConstraint("mood BETWEEN 1 AND 5", name="ck_check_ins_mood"),
        CheckConstraint("energy BETWEEN 1 AND 5", name="ck_check_ins_energy"),
        UniqueConstraint("user_id", "client_id", name="uq_check_ins_client"),
        Index("ix_check_ins_user_recorded", "user_id", "recorded_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    # Client-generated id that makes retries (e.g. from a widget queue) idempotent.
    client_id: Mapped[uuid.UUID | None] = mapped_column(default=None)
    # Retired: check-ins track energy only now. Kept for older entries and for widgets on
    # older builds, which still send it.
    mood: Mapped[int | None] = mapped_column(SmallInteger, default=None)
    # 1 = drained, 5 = full of energy.
    energy: Mapped[int] = mapped_column(SmallInteger)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ActivityType(Base):
    """user_id NULL marks a built-in type visible to everyone and not editable."""

    __tablename__ = "activity_types"
    __table_args__ = (UniqueConstraint("user_id", "name", name="uq_activity_types_name"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, default=None
    )
    name: Mapped[str] = mapped_column(String(60))
    measure: Mapped[str] = mapped_column(String(20))
    default_unit: Mapped[str] = mapped_column(String(10))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ActivityLog(Base):
    __tablename__ = "activity_logs"
    __table_args__ = (
        UniqueConstraint("user_id", "client_id", name="uq_activity_logs_client"),
        Index("ix_activity_logs_user_recorded", "user_id", "recorded_at"),
        CheckConstraint("energy_effect BETWEEN -1 AND 1", name="ck_activity_logs_energy_effect"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    activity_type_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("activity_types.id", ondelete="CASCADE"), index=True
    )
    client_id: Mapped[uuid.UUID | None] = mapped_column(default=None)
    value: Mapped[float] = mapped_column(Float)
    unit: Mapped[str] = mapped_column(String(10))
    normalised_value: Mapped[float] = mapped_column(Float)
    # How the activity changed the user's energy: -1 lowered it, 0 no difference, 1 raised it.
    # Null for logs made before this was asked, or by widgets on older builds.
    energy_effect: Mapped[int | None] = mapped_column(SmallInteger, default=None)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class HiddenActivityType(Base):
    """An activity the user has hidden from their pickers (built-in or their own). Past logs stay."""

    __tablename__ = "user_hidden_activity_type"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    activity_type_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("activity_types.id", ondelete="CASCADE"), primary_key=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class WidgetToken(Base):
    """Revocable credential held by the Android widgets; may only create check-ins and activity logs."""

    __tablename__ = "widget_tokens"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    label: Mapped[str] = mapped_column(String(60), default="Android widgets")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)
