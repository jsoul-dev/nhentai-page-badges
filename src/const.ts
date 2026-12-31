export const SELECTORS = {
  gallery: '.gallery',
  cover: 'a.cover',
  sveltekitFetchedScript: 'script[data-sveltekit-fetched]',
} as const;

export const UI_IDS = {
  badgeClass: 'nhpc-page-count',
  styleId: 'nhpc-page-count-style',
} as const;

export const API_MATCHERS = {
  pathPrefixes: ['/api/v2/', '/api/gallery/', '/api/galleries/'] as readonly string[],
  ignoredPrefixes: [
    '/api/v2/config',
    '/api/v2/zones',
    '/api/v2/notifications',
  ] as readonly string[],
  dataJsonSuffix: '/__data.json',
} as const;

// Preserve v4.0 storage keys so existing user caches carry over seamlessly.
export const STORAGE_KEYS = {
  pageCache: 'nhpc_page_count_cache_v40',
  routeCache: 'nhpc_page_count_route_cache_v40',
  rateLimit: 'nhpc_rate_limit_v1',
} as const;

export const CACHE_LIMITS = {
  pageTtlMs: 14 * 24 * 60 * 60 * 1000,
  pageMaxEntries: 2000,
  pageTouchSkipMs: 60_000,
  pageSaveDebounceMs: 300,
  routeTtlMs: 10 * 60 * 1000,
  routeMaxEntries: 100,
  maxReasonablePages: 100_000,
} as const;

// Conservative budget shared across all open nHentai tabs for the HTML fallback.
export const NETWORK_LIMITS = {
  requestWindowMs: 60 * 1000,
  maxRequestsPerWindow: 6,
  minHtmlRequestIntervalMs: 5000,
  navigationDelayMs: 900,
  recentApiActivityGraceMs: 1200,
  requestTimeoutMs: 15_000,
  maxAttemptsPerRoute: 2,
  rateLimitPauseBaseMs: 60 * 1000,
  rateLimitPauseMaxMs: 10 * 60 * 1000,
  errorPauseBaseMs: 15 * 1000,
} as const;

export const GALLERY_HREF_RE = /\/g\/(\d+)/;
export const GALLERY_DETAIL_PATH_RE = /^\/g\/(\d+)\/?$/;
export const DIGITS_RE = /^[1-9]\d*$/;
