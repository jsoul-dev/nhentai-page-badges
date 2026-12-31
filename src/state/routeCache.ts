import { CACHE_LIMITS, STORAGE_KEYS } from '@/const';
import type { RouteCacheRecord, StorageLike } from '@/typings';

/**
 * Strip hash fragments so anchor navigation does not look like a new route.
 */
export function normalizeRouteUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}${parsed.search}`;
  } catch {
    const hashIdx = url.indexOf('#');
    return hashIdx >= 0 ? url.slice(0, hashIdx) : url;
  }
}

function loadRouteRecord(storage: StorageLike | null): RouteCacheRecord {
  if (!storage) return {};

  try {
    const raw = storage.getItem(STORAGE_KEYS.routeCache);
    if (!raw) return {};

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }

    const clean: RouteCacheRecord = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      const ts = Number(value);
      if (Number.isFinite(ts) && ts > 0) {
        clean[normalizeRouteUrl(key)] = Math.max(clean[normalizeRouteUrl(key)] || 0, ts);
      }
    }

    return clean;
  } catch {
    return {};
  }
}

export class RouteCache {
  private readonly storage: StorageLike | null;
  private readonly now: () => number;
  private routes: RouteCacheRecord;

  constructor(storage?: StorageLike | null, now: () => number = Date.now) {
    this.storage = storage === undefined ? RouteCache.resolveDefaultStorage() : storage;
    this.now = now;
    this.routes = loadRouteRecord(this.storage);
  }

  private static resolveDefaultStorage(): StorageLike | null {
    try {
      return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
    } catch {
      return null;
    }
  }

  wasRecentlyFetched(url: string): boolean {
    const key = normalizeRouteUrl(url);
    const ts = this.routes[key] || 0;
    return ts > 0 && this.now() - ts < CACHE_LIMITS.routeTtlMs;
  }

  markFetched(url: string): void {
    const key = normalizeRouteUrl(url);
    this.routes[key] = this.now();

    const trimmed = Object.entries(this.routes)
      .sort((a, b) => b[1] - a[1])
      .slice(0, CACHE_LIMITS.routeMaxEntries);

    this.routes = Object.fromEntries(trimmed);

    if (!this.storage) return;

    try {
      this.storage.setItem(STORAGE_KEYS.routeCache, JSON.stringify(this.routes));
    } catch {
      // Optional optimization only.
    }
  }
}

export const routeCache = new RouteCache();
