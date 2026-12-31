import { GALLERY_HREF_RE, SELECTORS, UI_IDS } from '@/const';
import { pageCache } from '@/state/pageCache';

const BADGE_DIRECT_CHILD_SELECTOR = `:scope > .${UI_IDS.badgeClass}`;

const dirtyGalleries = new Set<HTMLElement>();
let fullScanPending = false;
let applyFrame = 0;

export function extractGalleryId(gallery: Element): string | null {
  const href = gallery.querySelector(SELECTORS.cover)?.getAttribute('href') ?? '';
  return href.match(GALLERY_HREF_RE)?.[1] ?? null;
}

/**
 * Short-circuiting check for whether any rendered gallery card lacks a cached page count.
 */
export function hasMissingGalleryCounts(): boolean {
  const galleries = document.querySelectorAll(SELECTORS.gallery);

  for (const gallery of galleries) {
    const gid = extractGalleryId(gallery);
    if (gid && pageCache.get(gid) === null) {
      return true;
    }
  }

  return false;
}

function createBadge(pages: number): HTMLSpanElement {
  const badge = document.createElement('span');
  badge.className = UI_IDS.badgeClass;
  badge.textContent = `${pages}P`;
  badge.title = `${pages} pages`;
  badge.setAttribute('aria-label', `${pages} pages`);
  return badge;
}

export function applyToGallery(gallery: Element): void {
  if (!(gallery instanceof HTMLElement)) return;
  if (!gallery.isConnected || !gallery.matches(SELECTORS.gallery)) return;

  // Svelte can reuse an existing `.gallery` element and swap only `a.cover`'s `href`,
  // so always derive the gallery ID from the live `href`.
  const gid = extractGalleryId(gallery);
  const badge = gallery.querySelector(BADGE_DIRECT_CHILD_SELECTOR);
  const pages = gid ? pageCache.get(gid) : null;

  if (pages === null) {
    badge?.remove();
    return;
  }

  const label = `${pages}P`;

  if (badge) {
    if (badge.textContent !== label) {
      badge.textContent = label;
      badge.setAttribute('title', `${pages} pages`);
      badge.setAttribute('aria-label', `${pages} pages`);
    }
    return;
  }

  // Attach to `.gallery` rather than the cover/thumbnail so thumbnail DOM rebuilds don't wipe it.
  gallery.appendChild(createBadge(pages));
}

function flushApply(): void {
  applyFrame = 0;

  if (fullScanPending) {
    fullScanPending = false;
    dirtyGalleries.clear();
    document.querySelectorAll(SELECTORS.gallery).forEach(applyToGallery);
    return;
  }

  for (const gallery of dirtyGalleries) {
    applyToGallery(gallery);
  }
  dirtyGalleries.clear();
}

export function scheduleFullApply(): void {
  fullScanPending = true;
  if (applyFrame) return;

  applyFrame = requestAnimationFrame(flushApply);
}

export function scheduleGalleryApply(galleries: Iterable<HTMLElement>): void {
  let added = false;

  for (const gallery of galleries) {
    dirtyGalleries.add(gallery);
    added = true;
  }

  if (!added || applyFrame) return;

  applyFrame = requestAnimationFrame(flushApply);
}
