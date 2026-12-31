import { SELECTORS } from '@/const';
import { harvestDetailPageCount } from '@/extractors/detailPage';
import { parseFetchedScript, parseFetchedScriptsFromDocument } from '@/extractors/sveltekitScripts';
import { installResponseHooks, setOnDataIngested } from '@/network/responseHooks';
import { configureRouteFallback, scheduleRouteFallback } from '@/network/routeFallback';
import { initPageCacheCrossTabSync, pageCache } from '@/state/pageCache';
import { normalizeRouteUrl } from '@/state/routeCache';
import { injectStyles } from '@/styles';
import { hasMissingGalleryCounts, scheduleFullApply, scheduleGalleryApply } from '@/ui/badges';
import { createHydrationGate } from '@/utils/hydration';

interface NavigationLike {
  addEventListener(type: string, listener: () => void): void;
}

let lastRouteUrl = normalizeRouteUrl(location.href);
let missingCheckScheduled = false;

const hydrationGate = createHydrationGate(() => {
  injectStyles();
  parseFetchedScriptsFromDocument(document);
  harvestDetailPageCount(document);
  scheduleFullApply();
  scheduleMissingCountCheck();
});

function scheduleMissingCountCheck(): void {
  if (!hydrationGate.isReady() || missingCheckScheduled) return;
  missingCheckScheduled = true;

  requestAnimationFrame(() => {
    missingCheckScheduled = false;
    if (hydrationGate.isReady() && hasMissingGalleryCounts()) {
      scheduleRouteFallback();
    }
  });
}

function handleRouteChange(): void {
  const current = normalizeRouteUrl(location.href);
  if (current === lastRouteUrl) return;

  lastRouteUrl = current;
  harvestDetailPageCount(document);

  if (!hydrationGate.isReady()) return;

  scheduleFullApply();
  scheduleRouteFallback();
}

function collectGalleriesFromElement(node: Element, out: Set<HTMLElement>): void {
  if (node instanceof HTMLElement && node.matches(SELECTORS.gallery)) {
    out.add(node);
  }

  const descendants = node.querySelectorAll(SELECTORS.gallery);
  for (const el of descendants) {
    if (el instanceof HTMLElement) {
      out.add(el);
    }
  }
}

const observer = new MutationObserver((mutations) => {
  injectStyles();
  handleRouteChange();

  if (!hydrationGate.isReady()) {
    hydrationGate.checkNow();
  }

  const canRender = hydrationGate.isReady();
  const touchedGalleries = new Set<HTMLElement>();
  let parsedNewScripts = false;

  for (const mutation of mutations) {
    if (mutation.type === 'attributes') {
      if (!canRender) continue;

      const target = mutation.target;
      if (
        mutation.attributeName === 'href' &&
        target instanceof HTMLAnchorElement &&
        target.matches(SELECTORS.cover)
      ) {
        const gallery = target.closest(SELECTORS.gallery);
        if (gallery instanceof HTMLElement) {
          touchedGalleries.add(gallery);
        }
      }
      continue;
    }

    if (canRender && mutation.target instanceof HTMLElement) {
      const parentGallery = mutation.target.closest(SELECTORS.gallery);
      if (parentGallery instanceof HTMLElement) {
        touchedGalleries.add(parentGallery);
      }
    }

    for (const node of mutation.addedNodes) {
      if (!(node instanceof Element)) continue;

      // Always parse fetched SSR scripts immediately (read-only) before SvelteKit removes them.
      if (node.tagName === 'SCRIPT') {
        if (parseFetchedScript(node)) parsedNewScripts = true;
        continue;
      }

      if (node.querySelector(SELECTORS.sveltekitFetchedScript)) {
        if (parseFetchedScriptsFromDocument(node) > 0) parsedNewScripts = true;
      }

      if (canRender) {
        collectGalleriesFromElement(node, touchedGalleries);
      }
    }
  }

  if (!canRender) return;

  if (parsedNewScripts) {
    scheduleFullApply();
  } else if (touchedGalleries.size > 0) {
    scheduleGalleryApply(touchedGalleries);
  }

  if (parsedNewScripts || touchedGalleries.size > 0) {
    scheduleMissingCountCheck();
  }
});

function startObserver(): void {
  if (!document.documentElement) {
    requestAnimationFrame(startObserver);
    return;
  }

  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['href'],
  });
}

function attachNavigationListeners(): void {
  window.addEventListener('popstate', handleRouteChange);

  // Progressive enhancement: Chromium Navigation API fires immediately on SPA pushState/replaceState.
  const nav = (window as Window & { navigation?: NavigationLike }).navigation;
  nav?.addEventListener('navigatesuccess', handleRouteChange);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !hydrationGate.isReady()) return;

    parseFetchedScriptsFromDocument(document);
    harvestDetailPageCount(document);
    scheduleFullApply();

    if (hasMissingGalleryCounts()) {
      scheduleRouteFallback(250);
    }
  });
}

// 1. Install passive Response.prototype hooks immediately at document-start.
setOnDataIngested(() => {
  if (hydrationGate.isReady()) {
    scheduleFullApply();
  }
});
installResponseHooks();

// 2. Wire fallback dependencies and cross-tab cache listeners.
configureRouteFallback({
  hasMissingCounts: hasMissingGalleryCounts,
  scheduleApply: () => {
    if (hydrationGate.isReady()) {
      scheduleFullApply();
    }
  },
});
pageCache.subscribe(() => {
  if (hydrationGate.isReady()) {
    scheduleFullApply();
  }
});
initPageCacheCrossTabSync();

// 3. Inject CSS into <head>, observe DOM passively, listen for SPA navigation,
//    and defer gallery badge DOM writes until Svelte 5 hydration finishes.
injectStyles();
startObserver();
attachNavigationListeners();
hydrationGate.start();

if (document.readyState === 'loading') {
  document.addEventListener(
    'DOMContentLoaded',
    () => {
      injectStyles();
      parseFetchedScriptsFromDocument(document);
      harvestDetailPageCount(document);
    },
    { once: true },
  );
} else {
  parseFetchedScriptsFromDocument(document);
  harvestDetailPageCount(document);
}
