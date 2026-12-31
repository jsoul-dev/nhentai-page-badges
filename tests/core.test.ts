import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { extractGalleryCounts } from '@/extractors/payload';
import { CrossTabRateLimiter, parseRetryAfterMs } from '@/network/rateLimiter';
import { isTrackedResponseUrl } from '@/network/responseHooks';
import { PageCache } from '@/state/pageCache';
import { normalizeRouteUrl, RouteCache } from '@/state/routeCache';
import type { StorageLike } from '@/typings';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

describe('extractGalleryCounts', () => {
  it('extracts gallery counts from nHentai API v2 paginated list responses without misreading root pagination', () => {
    const payload = {
      id: 12227,
      name: 'english',
      num_pages: 500,
      per_page: 25,
      page: 1,
      results: [
        { id: 512345, media_id: '2999111', title: { english: 'Sample A' }, num_pages: 32 },
        { id: '512346', thumbnail: 'https://cdn.example.test/g/2/thumb.jpg', num_pages: '48' },
      ],
    };

    const pairs = extractGalleryCounts(payload);
    assert.deepEqual(pairs, [
      ['512345', 32],
      ['512346', 48],
    ]);
  });

  it('extracts gallery counts from SvelteKit __data.json devalue flat-pool payloads', () => {
    const devaluePayload = {
      type: 'data',
      nodes: [
        null,
        {
          type: 'data',
          data: [
            { galleries: 1, page: 2, num_pages: 3, per_page: 4 },
            [5, 10],
            1,
            200,
            25,
            { id: 6, media_id: 7, english_title: 8, num_pages: 9 },
            600001,
            '3100001',
            'First Gallery',
            24,
            { id: 11, media_id: 12, english_title: 13, num_pages: 14 },
            600002,
            '3100002',
            'Second Gallery',
            64,
          ],
        },
      ],
    };

    const pairs = extractGalleryCounts(devaluePayload);
    assert.deepEqual(pairs, [
      ['600001', 24],
      ['600002', 64],
    ]);
  });

  it('handles circular references safely', () => {
    const gallery: Record<string, unknown> = {
      id: 777777,
      media_id: '999',
      num_pages: 18,
    };
    gallery.self = gallery;

    assert.deepEqual(extractGalleryCounts(gallery), [['777777', 18]]);
  });
});

describe('PageCache cross-tab merge', () => {
  it('merges concurrent tab writes instead of overwriting the other tab', () => {
    const sharedStorage = createMemoryStorage();
    let now = 1_700_000_000_000;

    const tabA = new PageCache(sharedStorage, () => now);
    const tabB = new PageCache(sharedStorage, () => now);

    tabA.set('100001', 28);
    tabA.flush();

    now += 1000;
    tabB.set('100002', 44);
    tabB.flush();

    const reloaded = new PageCache(sharedStorage, () => now);
    assert.equal(reloaded.get('100001'), 28);
    assert.equal(reloaded.get('100002'), 44);
  });

  it('notifies subscribers when syncing updates from another tab', () => {
    const sharedStorage = createMemoryStorage();
    const now = 1_700_000_000_000;

    const tabA = new PageCache(sharedStorage, () => now);
    const tabB = new PageCache(sharedStorage, () => now);

    const received: string[][] = [];
    tabB.subscribe((ids) => received.push([...ids]));

    tabA.set('200001', 36);
    tabA.flush();

    tabB.syncFromRawStorageValue(sharedStorage.getItem('nhpc_page_count_cache_v40'));
    assert.equal(tabB.get('200001'), 36);
    assert.deepEqual(received, [['200001']]);
  });
});

describe('RouteCache & URL normalization', () => {
  it('strips hash fragments so anchor changes reuse the same route cache entry', () => {
    assert.equal(
      normalizeRouteUrl('https://example.test/search/?q=test&page=2#top'),
      'https://example.test/search/?q=test&page=2',
    );

    const storage = createMemoryStorage();
    const cache = new RouteCache(storage, () => 1_700_000_000_000);
    cache.markFetched('https://example.test/search/?q=test#section-1');

    assert.equal(cache.wasRecentlyFetched('https://example.test/search/?q=test#section-2'), true);
    assert.equal(cache.wasRecentlyFetched('https://example.test/search/?q=other'), false);
  });
});

describe('CrossTabRateLimiter & Retry-After', () => {
  it('parses both delay-seconds and HTTP-date Retry-After headers', () => {
    const now = Date.UTC(2026, 9, 21, 7, 27, 0);
    assert.equal(parseRetryAfterMs('90', now), 90_000);
    assert.equal(parseRetryAfterMs('Wed, 21 Oct 2026 07:28:00 GMT', now), 60_000);
    assert.equal(parseRetryAfterMs('invalid', now), 0);
  });

  it('shares request interval, window budget, and 429 exponential backoff across tabs', () => {
    const sharedStorage = createMemoryStorage();
    let now = 1_700_000_000_000;

    const tabA = new CrossTabRateLimiter(sharedStorage, () => now);
    const tabB = new CrossTabRateLimiter(sharedStorage, () => now);

    assert.equal(tabA.getDelayMs(), 0);
    tabA.recordRequest();

    // Tab B immediately sees Tab A's request and enforces the 5s minimum interval.
    assert.equal(tabB.getDelayMs(), 5000);

    // Dispatch 5 more requests spaced by 5s across both tabs (6 total in 60s window).
    for (let i = 0; i < 5; i++) {
      now += 5000;
      const active = i % 2 === 0 ? tabB : tabA;
      assert.equal(active.getDelayMs(), 0);
      active.recordRequest();
    }

    // 7th request within 60s window must wait until the first timestamp ages out.
    now += 5000;
    assert.equal(tabB.getDelayMs(), 30_000);

    // Exponential backoff on consecutive 429s, shared globally across tabs.
    now += 60_000;
    const firstPause = tabA.recordFailure(429, 1, null);
    assert.equal(firstPause, 60_000);
    assert.equal(tabB.getDelayMs(), 60_000);

    now += 60_000;
    const secondPause = tabB.recordFailure(429, 1, null);
    assert.equal(secondPause, 120_000);

    // Success resets the streak back to base backoff.
    now += 120_000;
    tabA.recordSuccess();
    const afterResetPause = tabA.recordFailure(429, 1, null);
    assert.equal(afterResetPause, 60_000);
  });
});

describe('isTrackedResponseUrl', () => {
  it('matches same-origin gallery API and SvelteKit __data.json URLs while skipping non-gallery endpoints', () => {
    const origin = 'https://example.test';
    assert.equal(isTrackedResponseUrl('https://example.test/api/v2/galleries?page=2', origin), true);
    assert.equal(
      isTrackedResponseUrl('https://example.test/api/v2/galleries/popular', origin),
      true,
    );
    assert.equal(isTrackedResponseUrl('/api/v2/search?query=test', origin), true);
    assert.equal(isTrackedResponseUrl('https://example.test/tag/english/__data.json', origin), true);
    assert.equal(isTrackedResponseUrl('https://example.test/api/v2/config', origin), false);
    assert.equal(isTrackedResponseUrl('https://example.test/api/v2/zones', origin), false);
    assert.equal(isTrackedResponseUrl('https://example.test/api/v2/notifications', origin), false);
    assert.equal(isTrackedResponseUrl('', origin), false);
    assert.equal(isTrackedResponseUrl('https://evil.example/api/v2/galleries', origin), false);
    assert.equal(isTrackedResponseUrl('https://example.test/g/123456/', origin), false);
  });
});
