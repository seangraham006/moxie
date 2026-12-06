import { requireOptionalNativeModule } from 'expo';

type MoxieWidgetsNative = {
  isConfigured(): boolean;
  tokenId(): string | null;
  configure(apiUrl: string, tokenId: string, token: string): void;
  clear(): void;
  setLatest(mood: number, fatigue: number, atMillis: number): void;
  flush(): Promise<number>;
};

// Null on web, where there are no home-screen widgets.
const native = requireOptionalNativeModule<MoxieWidgetsNative>('MoxieWidgets');

export const MoxieWidgets = {
  available: native !== null,
  isConfigured: () => native?.isConfigured() ?? false,
  tokenId: () => native?.tokenId() ?? null,
  configure: (apiUrl: string, tokenId: string, token: string) =>
    native?.configure(apiUrl, tokenId, token),
  clear: () => native?.clear(),
  setLatest: (mood: number, fatigue: number, atMillis: number) =>
    native?.setLatest(mood, fatigue, atMillis),
  flush: () => native?.flush() ?? Promise.resolve(0),
};
