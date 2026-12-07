import { requireOptionalNativeModule } from 'expo';

type MoxieWidgetsNative = {
  isConfigured(): boolean;
  tokenId(): string | null;
  wanted(): boolean;
  configure(apiUrl: string, tokenId: string, token: string): void;
  clear(): void;
  setLatest(energy: number, atMillis: number): void;
  flush(): Promise<number>;
};

// Null on web, where there are no home-screen widgets.
const native = requireOptionalNativeModule<MoxieWidgetsNative>('MoxieWidgets');

export const MoxieWidgets = {
  available: native !== null,
  isConfigured: () => native?.isConfigured() ?? false,
  tokenId: () => native?.tokenId() ?? null,
  /** The user switched widgets on, even if their key has since been rejected and needs replacing. */
  wanted: () => native?.wanted() ?? false,
  configure: (apiUrl: string, tokenId: string, token: string) =>
    native?.configure(apiUrl, tokenId, token),
  clear: () => native?.clear(),
  setLatest: (energy: number, atMillis: number) => native?.setLatest(energy, atMillis),
  flush: () => native?.flush() ?? Promise.resolve(0),
};
