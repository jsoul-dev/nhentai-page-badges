import { NETWORK_LIMITS } from '@/const';
import { harvestDetailPageCount } from '@/extractors/detailPage';
import { parseFetchedScriptsFromDocument } from '@/extractors/sveltekitScripts';
import { rateLimiter } from '@/network/rateLimiter';
import { getLastApiActivityAt } from '@/network/responseHooks';
import { normalizeRouteUrl, routeCache } from '@/state/routeCache';

interface RouteFallbackDeps {
  hasMissingCounts: () => boolean;
  scheduleApply: () => void;
}

const routeAttempts = new Map<string, number>();

let inFlightPromise: Promise<void> | null = null;
let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
let deps: RouteFallbackDeps | null = null;

export function configureRouteFallback(nextDeps: RouteFallbackDeps): void {
  deps = nextDeps;
}

function handleFailure(normalizedUrl: string, attempt: number, response: Response | null): void {
  const status = response?.status ?? 0;
  const retryAfter = response?.headers?.get('Retry-After');
  const waitMs = rateLimiter.recordFailure(status, attempt, retryAfter);

  if (attempt >= NETWORK_LIMITS.maxAttemptsPerRoute) {
    // Stop retrying this route until ROUTE_TTL elapses.
    routeCache.markFetched(normalizedUrl);
    routeAttempts.delete(normalizedUrl);
    return;
  }

  scheduleRouteFallback(waitMs + 100);
}

async function requestRouteHtml(
  rawUrl: string,
  normalizedUrl: string,
  attempt: number,
): Promise<void> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), NETWORK_LIMITS.requestTimeoutMs);

  let response: Response | null = null;

  try {
    response = await fetch(rawUrl, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'force-cache',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    });

    if (response.ok) {
      const html = await response.text();
      // Parse off-DOM so nothing from the fetched document executes or mutates the live SPA.
      const doc = new DOMParser().parseFromString(html, 'text/html');

      parseFetchedScriptsFromDocument(doc);
      routeCache.markFetched(normalizedUrl);
      routeAttempts.delete(normalizedUrl);
      rateLimiter.recordSuccess();
      deps?.scheduleApply();
      return;
    }
  } catch {
    response = null;
  } finally {
    clearTimeout(timeout);
  }

  handleFailure(normalizedUrl, attempt, response);
}

async function attemptFallbackFetch(): Promise<void> {
  if (!deps) return;

  // Never send background fallback requests from hidden tabs (e.g. middle-clicked tabs).
  if (document.hidden) return;

  const rawUrl = location.href;
  const normalizedUrl = normalizeRouteUrl(rawUrl);

  if (routeCache.wasRecentlyFetched(normalizedUrl) || !deps.hasMissingCounts()) {
    return;
  }

  // A hard load already carries its SSR payload; wait for document parsing to finish.
  if (document.readyState === 'loading') {
    scheduleRouteFallback();
    return;
  }

  // If the page's own API/data response just arrived, give the SPA a moment to finish hydrating.
  const sinceLastApi = Date.now() - getLastApiActivityAt();
  if (sinceLastApi >= 0 && sinceLastApi < NETWORK_LIMITS.recentApiActivityGraceMs) {
    scheduleRouteFallback(NETWORK_LIMITS.recentApiActivityGraceMs - sinceLastApi + 100);
    return;
  }

  if (inFlightPromise) {
    scheduleRouteFallback(NETWORK_LIMITS.minHtmlRequestIntervalMs);
    return;
  }

  const delayMs = rateLimiter.getDelayMs();
  if (delayMs > 0) {
    scheduleRouteFallback(delayMs + 50);
    return;
  }

  const attempt = (routeAttempts.get(normalizedUrl) ?? 0) + 1;
  routeAttempts.set(normalizedUrl, attempt);

  rateLimiter.recordRequest();

  inFlightPromise = requestRouteHtml(rawUrl, normalizedUrl, attempt).finally(() => {
    inFlightPromise = null;
  });

  await inFlightPromise;
}

export function scheduleRouteFallback(delayMs: number = NETWORK_LIMITS.navigationDelayMs): void {
  if (fallbackTimer !== null) {
    clearTimeout(fallbackTimer);
  }

  fallbackTimer = setTimeout(() => {
    fallbackTimer = null;

    parseFetchedScriptsFromDocument(document);
    harvestDetailPageCount(document);
    deps?.scheduleApply();

    void attemptFallbackFetch();
  }, delayMs);
}
