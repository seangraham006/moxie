import type { User } from '../api/client';

/**
 * The consent screen's wording, numbered as in the API (CURRENT_CONSENT_VERSION in
 * backend/app/schemas.py). Consent only covers what the user was shown, so when the wording
 * changes to cover a new use of their data, raise this, update the API's number and the
 * screen, and everyone on an older version is asked again.
 *   1: store the data and show the user their own history.
 *   2: also analyse it, model their patterns and predict their energy and behaviour, from
 *      their own data only, shown only to them.
 */
export const CONSENT_VERSION = 2;

/** Agreed at all. Accounts from before versioning have no version: they agreed to version 1. */
export function agreedVersion(user: User): number {
  return user.health_consent_at ? (user.health_consent_version ?? 1) : 0;
}

export function hasCurrentConsent(user: User): boolean {
  return agreedVersion(user) >= CONSENT_VERSION;
}
