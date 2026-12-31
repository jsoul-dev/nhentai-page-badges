import { CACHE_LIMITS, DIGITS_RE } from '@/const';
import type { GalleryCountPair } from '@/typings';

const GALLERY_HINT_KEYS = new Set([
  'media_id',
  'title',
  'english_title',
  'japanese_title',
  'pretty_title',
  'thumbnail',
  'cover',
  'images',
  'upload_date',
  'tags',
  'tag_ids',
  'num_favorites',
  'blacklisted',
  'scanlator',
  'language',
  'lang',
]);

function parseGalleryId(value: unknown): string | null {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value > 0 ? String(value) : null;
  }

  if (typeof value === 'string' && DIGITS_RE.test(value)) {
    return value;
  }

  return null;
}

function parsePageCount(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value > 0 && value <= CACHE_LIMITS.maxReasonablePages
      ? value
      : null;
  }

  if (typeof value === 'string' && DIGITS_RE.test(value)) {
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed > 0 && parsed <= CACHE_LIMITS.maxReasonablePages
      ? parsed
      : null;
  }

  return null;
}

function isPaginationWrapper(obj: Record<string, unknown>): boolean {
  return 'per_page' in obj || Array.isArray(obj.results) || Array.isArray(obj.result);
}

function isLikelyGalleryObject(obj: Record<string, unknown>): boolean {
  if (isPaginationWrapper(obj)) return false;

  const keys = Object.keys(obj);
  if (keys.length === 2) return true;

  for (const key of keys) {
    if (GALLERY_HINT_KEYS.has(key)) return true;
  }

  return false;
}

function isValidPoolIndex(value: unknown, length: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < length;
}

/**
 * Extracts gallery counts from a SvelteKit devalue-flattened data pool (`__data.json` nodes[].data).
 * In SvelteKit's flat pool, objects store integer indices pointing into the pool array.
 */
function extractFromDevaluePool(pool: readonly unknown[], out: Map<string, number>): void {
  const len = pool.length;

  for (let i = 0; i < len; i++) {
    const entry = pool[i];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;

    const record = entry as Record<string, unknown>;
    if (!('id' in record) || !('num_pages' in record)) continue;
    if ('per_page' in record || 'results' in record || 'result' in record) continue;

    const idIdx = record.id;
    const pagesIdx = record.num_pages;
    if (!isValidPoolIndex(idIdx, len) || !isValidPoolIndex(pagesIdx, len)) continue;
    if (!isLikelyGalleryObject(record)) continue;

    const gid = parseGalleryId(pool[idIdx]);
    const pages = parsePageCount(pool[pagesIdx]);
    if (gid && pages !== null) {
      out.set(gid, pages);
    }
  }
}

function isSvelteKitDataPayload(
  value: unknown,
): value is { type: 'data'; nodes: readonly unknown[] } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return record.type === 'data' && Array.isArray(record.nodes);
}

/**
 * Extracts `[galleryId, numPages]` pairs from standard nHentai JSON responses
 * (`/api/v2/...`, `<script data-sveltekit-fetched>`) and SvelteKit `__data.json` payloads.
 */
export function extractGalleryCounts(payload: unknown): GalleryCountPair[] {
  if (!payload || typeof payload !== 'object') return [];

  const found = new Map<string, number>();

  // Handle SvelteKit __data.json payloads directly (devalue flat-pool format).
  if (isSvelteKitDataPayload(payload)) {
    for (const node of payload.nodes) {
      if (!node || typeof node !== 'object' || Array.isArray(node)) continue;
      const nodeRecord = node as Record<string, unknown>;
      if (nodeRecord.type !== 'data') continue;

      if (Array.isArray(nodeRecord.data)) {
        extractFromDevaluePool(nodeRecord.data, found);
      } else if (typeof nodeRecord.data === 'string') {
        try {
          const parsed: unknown = JSON.parse(nodeRecord.data);
          if (Array.isArray(parsed)) {
            extractFromDevaluePool(parsed, found);
          } else {
            for (const [id, pages] of extractGalleryCounts(parsed)) {
              found.set(id, pages);
            }
          }
        } catch {
          // Ignore malformed node payloads.
        }
      }
    }

    if (found.size > 0) {
      return Array.from(found.entries());
    }
  }

  // Iterative DFS over standard JSON objects/arrays with cycle protection.
  const seen = new Set<object>();
  const stack: unknown[] = [payload];

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || typeof current !== 'object') continue;
    if (seen.has(current)) continue;
    seen.add(current);

    if (Array.isArray(current)) {
      for (let i = current.length - 1; i >= 0; i--) {
        const item = current[i];
        if (item && typeof item === 'object') {
          stack.push(item);
        }
      }
      continue;
    }

    const record = current as Record<string, unknown>;

    if ('id' in record && 'num_pages' in record && isLikelyGalleryObject(record)) {
      const gid = parseGalleryId(record.id);
      const pages = parsePageCount(record.num_pages);
      if (gid && pages !== null) {
        found.set(gid, pages);
      }
    }

    for (const child of Object.values(record)) {
      if (child && typeof child === 'object') {
        stack.push(child);
      }
    }
  }

  return Array.from(found.entries());
}
