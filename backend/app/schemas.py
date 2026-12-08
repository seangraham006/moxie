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
    health_consent_version: int | None = None


# The consent screen's wording, numbered. Consent is only valid for what the user was told, so
# when the wording changes to cover a new use of their data, this goes up and the app asks again.
#   1: store the data and show the user their own history.
#   2: also analyse it, model the user's patterns and predict their energy and behaviour
#      (profiling), from their own data only, shown only to them.
# Storing entries needs any version; features that model or predict need version >= 2.
CURRENT_CONSENT_VERSION = 2


class HealthConsent(BaseModel):
    """Must be sent as true: consent is a deliberate act, never a default."""

    consent: bool
    # The wording the app showed. Builds from before versioning send none: they showed version 1.
    version: int = Field(default=1, ge=1, le=CURRENT_CONSENT_VERSION)

    @field_validator("consent")
    @classmethod
    def must_be_given(cls, value: bool) -> bool:
        if value is not True:
            raise ValueError("consent must be true")
        return value
