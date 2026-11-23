/**
 * The single network entry point of the app (PRIVACY_SAFETY §2.2).
 * - https only, host must be on the allowlist
 * - no cookies/credentials, no referrer; weather requests carry no headers at all
 * A test fails if `fetch(` appears anywhere else in src/.
 */
export const ALLOWED_HOSTS = ['api.open-meteo.com', 'geocoding-api.open-meteo.com'] as const;
/**
 * The AI helper (D-069, owner's test period): only used when a parent has switched it on and
 * entered their own key. Only clothing photos are sent; never her photo.
 */
export const AI_HOSTS = ['api.groq.com'] as const;

export class BlockedHostError extends Error {
  constructor(url: string) {
    super(`Blocked network request: ${url}`);
    this.name = 'BlockedHostError';
  }
}

/** Parse the host without relying on the URL class (its React Native support varies — NOT VERIFIED for RN 0.88). */
export function hostOf(url: string): string | null {
  const m = /^https:\/\/([a-z0-9.-]+)(?::443)?(?:[/?#]|$)/i.exec(url);
  return m ? m[1].toLowerCase() : null;
}

export function isAllowedUrl(url: string): boolean {
  const host = hostOf(url);
  return host !== null && (ALLOWED_HOSTS as readonly string[]).includes(host);
}

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export async function safeFetchJson<T>(url: string, opts: { timeoutMs?: number; fetchImpl?: FetchLike } = {}): Promise<T> {
  if (!isAllowedUrl(url)) throw new BlockedHostError(url);
  const doFetch: FetchLike = opts.fetchImpl ?? ((u, i) => fetch(u, i));
  const controller = typeof AbortController === 'undefined' ? undefined : new AbortController();
  const timer = controller ? setTimeout(() => controller.abort(), opts.timeoutMs ?? 10_000) : undefined;
  try {
    const res = await doFetch(url, {
      method: 'GET',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: controller?.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function isAiUrl(url: string): boolean {
  const host = hostOf(url);
  return host !== null && (AI_HOSTS as readonly string[]).includes(host);
}

export class HttpError extends Error {
  constructor(public status: number) {
    super(`HTTP ${status}`);
    this.name = 'HttpError';
  }
}

/** POST JSON to the AI host with the parent's key. Same rules: https, allowlist, no cookies or referrer. */
export async function safePostJson<T>(url: string, body: unknown, key: string, opts: { timeoutMs?: number; fetchImpl?: FetchLike } = {}): Promise<T> {
  if (!isAiUrl(url)) throw new BlockedHostError(url);
  const doFetch: FetchLike = opts.fetchImpl ?? ((u, i) => fetch(u, i));
  const controller = typeof AbortController === 'undefined' ? undefined : new AbortController();
  const timer = controller ? setTimeout(() => controller.abort(), opts.timeoutMs ?? 30_000) : undefined;
  try {
    const res = await doFetch(url, {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller?.signal,
    });
    if (!res.ok) throw new HttpError(res.status);
    return (await res.json()) as T;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
