const isDev = typeof __DEV__ !== 'undefined' && __DEV__;

const KEEP_AWAKE_ACTIVATE_ERROR = 'Unable to activate keep awake';

/**
 * In dev, Expo wraps the root with `withDevTools`, which calls `useKeepAwake` on mount.
 * On Android the Activity may not exist yet, so activation rejects and surfaces as
 * "Possible unhandled promise rejection".
 */
export function installKeepAwakeDevBootstrapFix(): void {
  if (!isDev) {
    return;
  }

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const keepAwake = require('expo-keep-awake') as typeof import('expo-keep-awake');
  const activate = keepAwake.activateKeepAwakeAsync.bind(keepAwake);

  keepAwake.activateKeepAwakeAsync = async (tag?: string) => {
    const maxAttempts = 8;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        await activate(tag);
        return;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (!message.includes(KEEP_AWAKE_ACTIVATE_ERROR)) {
          return;
        }
        if (attempt === maxAttempts - 1) {
          return;
        }
        await new Promise<void>((resolve) => setTimeout(resolve, 50 * (attempt + 1)));
      }
    }
  };
}