import { API_MATCHERS } from '@/const';
import { extractGalleryCounts } from '@/extractors/payload';
import { rateLimiter } from '@/network/rateLimiter';
import { pageCache } from '@/state/pageCache';

const HOOKED_FLAG = '__nhpcHooked';

type HookableMethod<T> = ((...args: unknown[]) => Promise<T>) & {
  [HOOKED_FLAG]?: boolean;
};

let lastApiActivityAt = 0;
let onDataIngestedCallback: (() => void) | null = null;

export function getLastApiActivityAt(): number {
  return lastApiActivityAt;
}

export function setOnDataIngested(cb: () => void): void {
  onDataIngestedCallback = cb;
}

export function isTrackedResponseUrl(rawUrl: string, origin: string = location.origin): boolean {
  if (!rawUrl) return false;

  try {
    const parsed = new URL(rawUrl, origin);
    if (parsed.origin !== origin) return false;

    const { pathname } = parsed;
    if (pathname.endsWith(API_MATCHERS.dataJsonSuffix)) {
      return true;
    }

    for (const ignored of API_MATCHERS.ignoredPrefixes) {
      if (pathname === ignored || pathname.startsWith(`${ignored}/`)) {
        return false;
      }
    }

    for (const prefix of API_MATCHERS.pathPrefixes) {
      if (pathname.startsWith(prefix)) return true;
    }

    return false;
  } catch {
    return false;
  }
}

function ingestPayload(body: unknown): void {
  if (!body || typeof body !== 'object') return;

  lastApiActivityAt = Date.now();
  const pairs = extractGalleryCounts(body);
  if (pairs.length > 0) {
    pageCache.setMany(pairs);
    onDataIngestedCallback?.();
  }
}

function observeResponseMeta(response: Response): void {
  lastApiActivityAt = Date.now();

  if (response.status === 429 || response.status === 403) {
    rateLimiter.observeExternalRateLimit(response.status, response.headers?.get('Retry-After'));
  }
}

/**
 * Passively hooks `Response.prototype.json` and `Response.prototype.text` to read
 * nHentai's own `/api/v2/` and SvelteKit `/__data.json` responses without sending
 * any extra requests or disturbing the caller's promise chain.
 */
export function installResponseHooks(): void {
  if (typeof Response === 'undefined') return;

  const proto = Response.prototype as Response & {
    json: HookableMethod<unknown>;
    text: HookableMethod<string>;
  };

  const nativeJson = proto.json;
  const nativeText = proto.text;

  if (
    typeof nativeJson !== 'function' ||
    typeof nativeText !== 'function' ||
    nativeJson[HOOKED_FLAG]
  ) {
    return;
  }

  const ignore = (): void => {};

  const hookedJson: HookableMethod<unknown> = function json(this: Response, ...args: unknown[]) {
    const result = nativeJson.apply(this, args);

    try {
      if (isTrackedResponseUrl(this.url)) {
        observeResponseMeta(this);
        result.then(ingestPayload, ignore);
      }
    } catch {
      // Never interfere with the page's own requests.
    }

    return result;
  };

  const hookedText: HookableMethod<string> = function text(this: Response, ...args: unknown[]) {
    const result = nativeText.apply(this, args);

    try {
      if (isTrackedResponseUrl(this.url)) {
        observeResponseMeta(this);
        result.then((raw) => {
          if (!raw) return;
          try {
            ingestPayload(JSON.parse(raw));
          } catch {
            // Response body was not JSON.
          }
        }, ignore);
      }
    } catch {
      // Never interfere with the page's own requests.
    }

    return result;
  };

  hookedJson[HOOKED_FLAG] = true;
  hookedText[HOOKED_FLAG] = true;

  proto.json = hookedJson;
  proto.text = hookedText;
}
