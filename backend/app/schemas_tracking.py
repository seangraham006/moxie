import math
import uuid
from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, computed_field, field_validator, model_validator


def _as_utc(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _check_recorded_at(value: datetime) -> datetime:
    if value.tzinfo is None:
        raise ValueError("recorded_at must include a timezone")
    if value > datetime.now(timezone.utc) + timedelta(minutes=5):
        raise ValueError("recorded_at cannot be in the future")
    return value


MAX_BACKDATE = timedelta(days=7)


def _check_new_recorded_at(value: datetime) -> datetime:
    value = _check_recorded_at(value)
    if value < datetime.now(timezone.utc) - MAX_BACKDATE:
        raise ValueError("recorded_at can be at most 7 days ago for a new entry")
    return value


# Inputs must be timezone-aware and not in the future; outputs are always UTC-aware. New entries
# can be backdated up to a week (the Log screen's "When"); edits can move an entry further back.
RecordedAtIn = Annotated[datetime, AfterValidator(_check_recorded_at)]
RecordedAtNew = Annotated[datetime, AfterValidator(_check_new_recorded_at)]
UtcDatetime = Annotated[datetime, AfterValidator(_as_utc)]


def fatigue_to_energy(fatigue: int) -> int:
    """Check-ins used to record mental fatigue (5 = exhausted); energy is its reverse (5 = full)."""
    return 6 - fatigue


class _LegacyFatigue(BaseModel):
    """Accepts the old mental_fatigue field as well as energy.

    Widgets on phones that haven't installed the energy build yet (and check-ins they queued
    offline) still send mental_fatigue. Remove once every phone runs the energy build.
    """

    mental_fatigue: int | None = Field(default=None, ge=1, le=5, exclude=True)

    @model_validator(mode="after")
    def _energy_from_fatigue(self):
        if getattr(self, "energy") is None and self.mental_fatigue is not None:
            self.energy = fatigue_to_energy(self.mental_fatigue)
        return self


class CheckInCreate(_LegacyFatigue):
    # Retired (check-ins are energy only); still accepted from widgets on older builds.
    mood: int | None = Field(default=None, ge=1, le=5)
    energy: int | None = Field(default=None, ge=1, le=5)
    recorded_at: RecordedAtNew | None = None
    client_id: uuid.UUID | None = None

    @model_validator(mode="after")
    def _energy_required(self):
        if self.energy is None:
            raise ValueError("energy is required")
        return self


class CheckInUpdate(_LegacyFatigue):
    mood: int | None = Field(default=None, ge=1, le=5)
    energy: int | None = Field(default=None, ge=1, le=5)
    recorded_at: RecordedAtIn | None = None


class CheckInOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    mood: int | None
    energy: int
    recorded_at: UtcDatetime

    @computed_field
    @property
    def mental_fatigue(self) -> int:
        """For app versions from before energy; the same scale reversed. Remove with _LegacyFatigue."""
        return fatigue_to_energy(self.energy)


def _clean_name(value: str) -> str:
    value = " ".join(value.split())
    if not value:
        raise ValueError("name cannot be empty")
    return value


class ActivityTypeCreate(BaseModel):
    name: str = Field(max_length=60)
    measure: str
    default_unit: str | None = None

    _clean = field_validator("name")(_clean_name)


class ActivityTypeUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=60)
    default_unit: str | None = None

    @field_validator("name")
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        return None if value is None else _clean_name(value)


class ActivityTypeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    measure: str
    default_unit: str
    builtin: bool
    # Left out of the Log picker and the compare chart; past entries still show in History.
    hidden: bool = False


# -1 = the activity lowered energy, 0 = no difference, 1 = raised it.
EnergyEffect = Literal[-1, 0, 1]


class ActivityLogCreate(BaseModel):
    activity_type_id: uuid.UUID
    value: float = Field(allow_inf_nan=False)
    unit: str | None = None
    # Optional only so widgets on older builds keep working; the app and new widgets require it.
    energy_effect: EnergyEffect | None = None
    recorded_at: RecordedAtNew | None = None
    client_id: uuid.UUID | None = None


class ActivityLogUpdate(BaseModel):
    value: float | None = Field(default=None, allow_inf_nan=False)
    unit: str | None = None
    energy_effect: EnergyEffect | None = None
    recorded_at: RecordedAtIn | None = None

    @field_validator("value")
    @classmethod
    def _finite(cls, value: float | None) -> float | None:
        if value is not None and not math.isfinite(value):
            raise ValueError("value must be finite")
        return value


class ActivityLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    activity_type_id: uuid.UUID
    value: float
    unit: str
    normalised_value: float
    energy_effect: int | None
    recorded_at: UtcDatetime


class MeasureOut(BaseModel):
    key: str
    label: str
    canonical_unit: str
    units: list[str]
    min_value: float
    max_value: float
    integer: bool


class WidgetTokenCreated(BaseModel):
    id: uuid.UUID
    token: str


class WidgetTokenOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    label: str
    created_at: UtcDatetime
    last_used_at: UtcDatetime | None
    revoked_at: UtcDatetime | None
