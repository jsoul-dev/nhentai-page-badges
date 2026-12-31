import { SELECTORS } from '@/const';
import { extractGalleryCounts } from '@/extractors/payload';
import { pageCache } from '@/state/pageCache';

const parsedScripts = new WeakSet<HTMLScriptElement>();

/**
 * Parse a single `<script data-sveltekit-fetched>` tag and cache any gallery page counts inside.
 * Returns `true` if the script was newly parsed.
 */
export function parseFetchedScript(node: Node): boolean {
  if (!(node instanceof HTMLScriptElement)) return false;
  if (!node.hasAttribute('data-sveltekit-fetched')) return false;
  if (parsedScripts.has(node)) return false;

  const raw = node.textContent || '';

  // SvelteKit can insert the script element before streaming its text content.
  if (!raw.trim()) return false;

  try {
    const outer: unknown = JSON.parse(raw);
    if (!outer || typeof outer !== 'object') return false;

    let body: unknown = (outer as { body?: unknown }).body;
    if (typeof body === 'string') {
      body = JSON.parse(body);
    }

    if (!body || typeof body !== 'object') return false;

    const pairs = extractGalleryCounts(body);
    pageCache.setMany(pairs);
    parsedScripts.add(node);
    return true;
  } catch {
    return false;
  }
}

/**
 * Scan a document (live DOM or off-DOM DOMParser result) for SvelteKit fetched payload scripts.
 */
export function parseFetchedScriptsFromDocument(root: ParentNode): number {
  let count = 0;

  root.querySelectorAll(SELECTORS.sveltekitFetchedScript).forEach((script) => {
    if (parseFetchedScript(script)) count++;
  });

  return count;
}
