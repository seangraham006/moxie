import math
import uuid
from datetime import datetime, timedelta, timezone
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, field_validator


def _as_utc(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _check_recorded_at(value: datetime) -> datetime:
    if value.tzinfo is None:
        raise ValueError("recorded_at must include a timezone")
    if value > datetime.now(timezone.utc) + timedelta(minutes=5):
        raise ValueError("recorded_at cannot be in the future")
    return value


# Inputs must be timezone-aware and not in the future; outputs are always UTC-aware.
RecordedAtIn = Annotated[datetime, AfterValidator(_check_recorded_at)]
UtcDatetime = Annotated[datetime, AfterValidator(_as_utc)]


class CheckInCreate(BaseModel):
    mood: int = Field(ge=1, le=5)
    mental_fatigue: int = Field(ge=1, le=5)
    recorded_at: RecordedAtIn | None = None
    client_id: uuid.UUID | None = None


class CheckInUpdate(BaseModel):
    mood: int | None = Field(default=None, ge=1, le=5)
    mental_fatigue: int | None = Field(default=None, ge=1, le=5)
    recorded_at: RecordedAtIn | None = None


class CheckInOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    mood: int
    mental_fatigue: int
    recorded_at: UtcDatetime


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


class ActivityLogCreate(BaseModel):
    activity_type_id: uuid.UUID
    value: float = Field(allow_inf_nan=False)
    unit: str | None = None
    recorded_at: RecordedAtIn | None = None
    client_id: uuid.UUID | None = None


class ActivityLogUpdate(BaseModel):
    value: float | None = Field(default=None, allow_inf_nan=False)
    unit: str | None = None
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
