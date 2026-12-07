import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.schemas_tracking import UtcDatetime


class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)

    @field_validator("email")
    @classmethod
    def normalise_email(cls, value: str) -> str:
        return value.lower()


class GoogleSignIn(BaseModel):
    id_token: str = Field(min_length=1, max_length=4096)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=1, max_length=256)


class TokenPair(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: EmailStr
    health_consent_at: UtcDatetime | None = None


class HealthConsent(BaseModel):
    """Must be sent as true: consent is a deliberate act, never a default."""

    consent: bool

    @field_validator("consent")
    @classmethod
    def must_be_given(cls, value: bool) -> bool:
        if value is not True:
            raise ValueError("consent must be true")
        return value
