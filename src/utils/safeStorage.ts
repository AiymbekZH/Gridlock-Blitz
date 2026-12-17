/**
 * Iframe-safe browser storage wrapper.
 * In sandboxed iframes (such as itch.io embeds when third-party cookies/storage are blocked),
 * merely reading the `window.localStorage` getter throws a SecurityError DOMException.
 * This utility safely falls back to an in-memory map so the game never crashes.
 */
const memoryFallback = new Map<string, string>();

export const safeStorage = {
  getItem(key: string): string | null {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(key);
      }
    } catch {
      // Blocked by sandboxed iframe / third-party storage policy
    }
    return memoryFallback.get(key) ?? null;
  },

  setItem(key: string, value: string): void {
    memoryFallback.set(key, value);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
      }
    } catch {
      // Blocked by sandboxed iframe / third-party storage policy
    }
  },

  removeItem(key: string): void {
    memoryFallback.delete(key);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
      }
    } catch {
      // Blocked by sandboxed iframe / third-party storage policy
    }
  },

  clearMemory(): void {
    memoryFallback.clear();
  },
};
