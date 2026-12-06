"""Verifies Google Sign-In ID tokens (web and Android) against Google's published keys."""

from functools import lru_cache

import jwt

from app.config import get_settings

GOOGLE_CERTS = "https://www.googleapis.com/oauth2/v3/certs"
GOOGLE_ISSUERS = ("accounts.google.com", "https://accounts.google.com")


class GoogleTokenError(Exception):
    pass


@lru_cache
def _keys() -> jwt.PyJWKClient:
    # Caches Google's signing keys between requests.
    return jwt.PyJWKClient(GOOGLE_CERTS, cache_keys=True, lifespan=3600)


def verify_google_id_token(token: str) -> dict:
    """Returns the token's claims if Google signed it for one of our client IDs."""
    audiences = get_settings().google_client_ids
    if not audiences:
        raise GoogleTokenError("Google sign-in is not configured")
    try:
        key = _keys().get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            key.key,
            algorithms=["RS256"],
            audience=audiences,
            options={"require": ["exp", "iat", "iss", "aud", "sub"]},
        )
    except jwt.PyJWTError as error:
        raise GoogleTokenError("Invalid Google sign-in") from error
    if claims.get("iss") not in GOOGLE_ISSUERS:
        raise GoogleTokenError("Invalid Google sign-in")
    if not claims.get("email") or claims.get("email_verified") is not True:
        raise GoogleTokenError("Your Google account needs a verified email address")
    return claims
