export interface PageCacheEntry {
  pages: number;
  ts: number;
}

export type PageCacheRecord = Record<string, PageCacheEntry>;

export type RouteCacheRecord = Record<string, number>;

export interface RateLimitState {
  requestTimes: number[];
  lastRequestAt: number;
  pausedUntil: number;
  rateLimitStreak: number;
}

export type GalleryCountPair = readonly [id: string, pages: number];

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
