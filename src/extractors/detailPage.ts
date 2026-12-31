import { DIGITS_RE, GALLERY_DETAIL_PATH_RE } from '@/const';
import { pageCache } from '@/state/pageCache';

/**
 * Opportunistically harvests the current gallery's page count when viewing `/g/<id>/`
 * directly from the rendered page info tags (zero network requests).
 */
export function harvestDetailPageCount(
  doc: Document = document,
  pathname: string = location.pathname,
): boolean {
  const match = pathname.match(GALLERY_DETAIL_PATH_RE);
  if (!match) return false;

  const gid = match[1];
  if (pageCache.get(gid) !== null) return false;

  // Classic & SvelteKit nHentai gallery info rows: `.tag-container` starting with "Pages:"
  const containers = doc.querySelectorAll('.tag-container');
  for (const container of containers) {
    const firstText = container.firstChild?.textContent?.trim().toLowerCase() ?? '';
    if (!firstText.startsWith('pages')) continue;

    const nameEl = container.querySelector('.tag .name, .tag');
    const rawCount = nameEl?.textContent?.trim() ?? '';
    if (DIGITS_RE.test(rawCount)) {
      return pageCache.set(gid, Number(rawCount));
    }
  }

  return false;
}
