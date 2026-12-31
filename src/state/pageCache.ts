import { CACHE_LIMITS, DIGITS_RE, STORAGE_KEYS } from '@/const';
import type { GalleryCountPair, PageCacheRecord, StorageLike } from '@/typings';

type CacheChangeListener = (updatedIds: readonly string[]) => void;

function isValidPages(pages: number): boolean {
  return Number.isInteger(pages) && pages > 0 && pages <= CACHE_LIMITS.maxReasonablePages;
}

function parsePageCache(raw: string | null, now: number): PageCacheRecord {
  if (!raw) return {};

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }

    const clean: PageCacheRecord = {};

    for (const [id, entry] of Object.entries(parsed as Record<string, unknown>)) {
      if (!DIGITS_RE.test(id) || !entry || typeof entry !== 'object') continue;

      const record = entry as { pages?: unknown; ts?: unknown };
      const pages = Number(record.pages);
      const ts = Number(record.ts);

      if (isValidPages(pages) && Number.isFinite(ts) && now - ts < CACHE_LIMITS.pageTtlMs) {
        clean[id] = { pages, ts };
      }
    }

    return clean;
  } catch {
    return {};
  }
}

function trimEntries(record: PageCacheRecord, now: number): PageCacheRecord {
  const fresh = Object.entries(record)
    .filter(([, entry]) => now - entry.ts < CACHE_LIMITS.pageTtlMs)
    .sort((a, b) => b[1].ts - a[1].ts)
    .slice(0, CACHE_LIMITS.pageMaxEntries);

  return Object.fromEntries(fresh);
}

export class PageCache {
  private readonly storage: StorageLike | null;
  private readonly now: () => number;
  private readonly listeners = new Set<CacheChangeListener>();
  private readonly dirtyIds = new Set<string>();
  private entries: PageCacheRecord;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(storage?: StorageLike | null, now: () => number = Date.now) {
    this.storage = storage === undefined ? PageCache.resolveDefaultStorage() : storage;
    this.now = now;
    this.entries = this.readFromStorage();
  }

  private static resolveDefaultStorage(): StorageLike | null {
    try {
      return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch {
      return null;
    }
  }

  private readFromStorage(): PageCacheRecord {
    if (!this.storage) return {};

    try {
      return parsePageCache(this.storage.getItem(STORAGE_KEYS.pageCache), this.now());
    } catch {
      return {};
    }
  }

  subscribe(listener: CacheChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(updatedIds: readonly string[]): void {
    if (updatedIds.length === 0) return;

    for (const listener of this.listeners) {
      try {
        listener(updatedIds);
      } catch {
        // Isolate subscriber errors.
      }
    }
  }

  get(id: string): number | null {
    const entry = this.entries[id];
    if (!entry) return null;

    if (
      !isValidPages(entry.pages) ||
      !Number.isFinite(entry.ts) ||
      this.now() - entry.ts >= CACHE_LIMITS.pageTtlMs
    ) {
      delete this.entries[id];
      return null;
    }

    return entry.pages;
  }

  set(id: string | number, pages: number): boolean {
    const gid = String(id);
    const count = Number(pages);

    if (!DIGITS_RE.test(gid) || !isValidPages(count)) return false;

    const now = this.now();
    const existing = this.entries[gid];

    if (
      existing &&
      existing.pages === count &&
      Number.isFinite(existing.ts) &&
      now - existing.ts < CACHE_LIMITS.pageTouchSkipMs
    ) {
      return false;
    }

    const changedValue = !existing || existing.pages !== count;
    this.entries[gid] = { pages: count, ts: now };
    this.dirtyIds.add(gid);
    this.scheduleFlush();

    if (changedValue) {
      this.emit([gid]);
    }

    return changedValue;
  }

  setMany(pairs: Iterable<GalleryCountPair>): number {
    const now = this.now();
    const changedIds: string[] = [];
    let touched = false;

    for (const [rawId, rawPages] of pairs) {
      const gid = String(rawId);
      const count = Number(rawPages);

      if (!DIGITS_RE.test(gid) || !isValidPages(count)) continue;

      const existing = this.entries[gid];
      if (
        existing &&
        existing.pages === count &&
        Number.isFinite(existing.ts) &&
        now - existing.ts < CACHE_LIMITS.pageTouchSkipMs
      ) {
        continue;
      }

      if (!existing || existing.pages !== count) {
        changedIds.push(gid);
      }

      this.entries[gid] = { pages: count, ts: now };
      this.dirtyIds.add(gid);
      touched = true;
    }

    if (touched) {
      this.scheduleFlush();
    }

    if (changedIds.length > 0) {
      this.emit(changedIds);
    }

    return changedIds.length;
  }

  /**
   * Merge updates written by another tab (triggered via window 'storage' event).
   */
  syncFromRawStorageValue(raw: string | null): number {
    const incoming = parsePageCache(raw, this.now());
    const changedIds: string[] = [];

    for (const [id, entry] of Object.entries(incoming)) {
      const current = this.entries[id];
      if (!current || entry.ts > current.ts) {
        const valueChanged = !current || current.pages !== entry.pages;
        this.entries[id] = entry;
        if (valueChanged) changedIds.push(id);
      }
    }

    if (changedIds.length > 0) {
      this.emit(changedIds);
    }

    return changedIds.length;
  }

  /**
   * Flush dirty keys into localStorage while merging any concurrent writes from other tabs.
   */
  flush(): void {
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }

    if (!this.storage || this.dirtyIds.size === 0) return;

    const now = this.now();
    const persisted = this.readFromStorage();
    const merged: PageCacheRecord = { ...persisted };

    for (const [id, entry] of Object.entries(this.entries)) {
      const existing = merged[id];
      if (!existing || entry.ts >= existing.ts) {
        merged[id] = entry;
      }
    }

    const trimmed = trimEntries(merged, now);
    this.entries = trimmed;
    this.dirtyIds.clear();

    try {
      this.storage.setItem(STORAGE_KEYS.pageCache, JSON.stringify(trimmed));
    } catch {
      // Cache persistence is best-effort.
    }
  }

  private scheduleFlush(): void {
    if (this.saveTimer !== null) return;

    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flush();
    }, CACHE_LIMITS.pageSaveDebounceMs);
  }
}

export const pageCache = new PageCache();

export function initPageCacheCrossTabSync(): void {
  if (typeof window === 'undefined') return;

  window.addEventListener('storage', (event: StorageEvent) => {
    if (event.key === STORAGE_KEYS.pageCache) {
      pageCache.syncFromRawStorageValue(event.newValue);
    }
  });
}
