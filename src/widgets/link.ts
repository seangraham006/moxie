import { API_URL } from '../api/client';
import { tracking } from '../api/tracking';
import { MoxieWidgets } from '../../modules/moxie-widgets';

/** Gives the native widgets their own revocable token that can only create check-ins. */
export async function enableWidgets(): Promise<void> {
  const { id, token } = await tracking.createWidgetToken();
  MoxieWidgets.configure(API_URL, id, token);
}

/**
 * If the user switched widgets on but their key is gone (the server rejected it, or the phone
 * lost its encryption key), issues a new one, so the setting doesn't silently turn itself off.
 */
export async function repairWidgets(): Promise<void> {
  if (MoxieWidgets.wanted() && !MoxieWidgets.isConfigured()) await enableWidgets();
}

/** Revokes the widget token on the server (best effort) and wipes everything the widgets hold. */
export async function disableWidgets(): Promise<void> {
  const id = MoxieWidgets.tokenId();
  if (id) await tracking.revokeWidgetToken(id).catch(() => {});
  MoxieWidgets.clear();
}
