import { NETWORK_LIMITS, STORAGE_KEYS } from '@/const';
import type { RateLimitState, StorageLike } from '@/typings';

const EMPTY_STATE: RateLimitState = {
  requestTimes: [],
  lastRequestAt: 0,
  pausedUntil: 0,
  rateLimitStreak: 0,
};

/**
 * Parses an HTTP `Retry-After` header value, supporting both delay-seconds and HTTP-date formats.
 * Returns delay in milliseconds, or `0` if invalid/missing.
 */
export function parseRetryAfterMs(
  headerValue: string | null | undefined,
  now: number = Date.now(),
): number {
  if (!headerValue) return 0;

  const trimmed = headerValue.trim();
  if (!trimmed) return 0;

  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds * 1000) : 0;
  }

  const targetMs = Date.parse(trimmed);
  if (Number.isFinite(targetMs)) {
    return Math.max(0, targetMs - now);
  }

  return 0;
}

function sanitizeState(raw: unknown, now: number): RateLimitState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...EMPTY_STATE, requestTimes: [] };
  }

  const record = raw as Partial<RateLimitState>;
  const requestTimes = Array.isArray(record.requestTimes)
    ? record.requestTimes
        .map(Number)
        .filter((ts) => Number.isFinite(ts) && ts > 0 && now - ts < NETWORK_LIMITS.requestWindowMs)
        .sort((a, b) => a - b)
    : [];

  const lastRequestAt =
    typeof record.lastRequestAt === 'number' && Number.isFinite(record.lastRequestAt)
      ? record.lastRequestAt
      : 0;

  const pausedUntil =
    typeof record.pausedUntil === 'number' && Number.isFinite(record.pausedUntil)
      ? record.pausedUntil
      : 0;

  const rateLimitStreak =
    typeof record.rateLimitStreak === 'number' &&
    Number.isInteger(record.rateLimitStreak) &&
    record.rateLimitStreak > 0
      ? record.rateLimitStreak
      : 0;

  return {
    requestTimes,
    lastRequestAt,
    pausedUntil,
    rateLimitStreak,
  };
}

/**
 * Cross-tab coordinated rate limiter backed by `localStorage`.
 * Ensures multiple open nHentai tabs share a single conservative request window
 * and immediately honor global backoff whenever any tab observes a 429/403.
 */
export class CrossTabRateLimiter {
  private readonly storage: StorageLike | null;
  private readonly now: () => number;
  private fallbackState: RateLimitState = { ...EMPTY_STATE, requestTimes: [] };

  constructor(storage?: StorageLike | null, now: () => number = Date.now) {
    this.storage = storage === undefined ? CrossTabRateLimiter.resolveDefaultStorage() : storage;
    this.now = now;
  }

  private static resolveDefaultStorage(): StorageLike | null {
    try {
      return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch {
      return null;
    }
  }

  private readState(): RateLimitState {
    const now = this.now();

    if (!this.storage) {
      this.fallbackState = sanitizeState(this.fallbackState, now);
      return this.fallbackState;
    }

    try {
      const raw = this.storage.getItem(STORAGE_KEYS.rateLimit);
      const state = raw
        ? sanitizeState(JSON.parse(raw), now)
        : { ...EMPTY_STATE, requestTimes: [] };
      this.fallbackState = state;
      return state;
    } catch {
      this.fallbackState = sanitizeState(this.fallbackState, now);
      return this.fallbackState;
    }
  }

  private writeState(state: RateLimitState): void {
    this.fallbackState = state;

    if (!this.storage) return;

    try {
      this.storage.setItem(STORAGE_KEYS.rateLimit, JSON.stringify(state));
    } catch {
      // Fall back to in-memory state if storage is unavailable.
    }
  }

  /**
   * Milliseconds until the next fallback HTML request is allowed across all tabs; `0` means now.
   */
  getDelayMs(): number {
    const now = this.now();
    const state = this.readState();

    let wait = Math.max(
      state.lastRequestAt + NETWORK_LIMITS.minHtmlRequestIntervalMs - now,
      state.pausedUntil - now,
      0,
    );

    if (state.requestTimes.length >= NETWORK_LIMITS.maxRequestsPerWindow) {
      wait = Math.max(wait, state.requestTimes[0] + NETWORK_LIMITS.requestWindowMs - now);
    }

    return wait;
  }

  /**
   * Records a newly dispatched fallback HTML request.
   */
  recordRequest(): void {
    const now = this.now();
    const state = this.readState();
    state.lastRequestAt = now;
    state.requestTimes.push(now);
    this.writeState(state);
  }

  /**
   * Resets consecutive rate-limit backoff streak after a healthy response.
   */
  recordSuccess(): void {
    const state = this.readState();
    if (state.rateLimitStreak === 0) return;

    state.rateLimitStreak = 0;
    this.writeState(state);
  }

  /**
   * Applies exponential backoff on 429/403 (honoring Retry-After) or linear backoff on other errors.
   * Returns the resulting pause duration in milliseconds.
   */
  recordFailure(status: number, attempt: number, retryAfterHeader?: string | null): number {
    const now = this.now();
    const state = this.readState();

    if (status === 429 || status === 403) {
      const nextStreak = state.rateLimitStreak + 1;
      const exponentialPause = Math.min(
        NETWORK_LIMITS.rateLimitPauseBaseMs * 2 ** (nextStreak - 1),
        NETWORK_LIMITS.rateLimitPauseMaxMs,
      );
      const requested = parseRetryAfterMs(retryAfterHeader, now);
      const pauseDuration = Math.min(
        Math.max(requested, exponentialPause),
        NETWORK_LIMITS.rateLimitPauseMaxMs,
      );

      state.rateLimitStreak = nextStreak;
      state.pausedUntil = Math.max(state.pausedUntil, now + pauseDuration);
      this.writeState(state);
      return Math.max(0, state.pausedUntil - now);
    }

    const pauseDuration = NETWORK_LIMITS.errorPauseBaseMs * Math.max(1, attempt);
    state.pausedUntil = Math.max(state.pausedUntil, now + pauseDuration);
    this.writeState(state);
    return Math.max(0, state.pausedUntil - now);
  }

  /**
   * Passively applies global backoff if the page's own API request receives a 429/403.
   */
  observeExternalRateLimit(status: number, retryAfterHeader?: string | null): void {
    if (status !== 429 && status !== 403) return;
    this.recordFailure(status, 1, retryAfterHeader);
  }
}

export const rateLimiter = new CrossTabRateLimiter();
