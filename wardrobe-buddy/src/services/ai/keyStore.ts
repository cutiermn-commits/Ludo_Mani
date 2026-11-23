import { deviceStorage } from '@/data/kv';

/**
 * The parent's Groq key (D-069): kept on this device only, outside the app data, so it is never
 * in the parent export. "Delete everything" removes it too.
 */
const KEY = 'wb:secret:groq';

export const aiKey = {
  /** Null when there is no key or storage can't be read (the helper then simply stays off). */
  get: async (): Promise<string | null> => {
    try {
      return (await deviceStorage.getItem(KEY)) || null;
    } catch {
      return null;
    }
  },
  set: (v: string) => deviceStorage.setItem(KEY, v.trim()),
  clear: async () => {
    try {
      await deviceStorage.removeItem(KEY);
    } catch {
      // nothing stored, or storage unavailable: nothing to remove
    }
  },
};
