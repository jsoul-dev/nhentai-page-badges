const SVELTE_ANNOUNCER_ID = 'svelte-announcer';

const SVELTE5_EVENT_PROPS = [
  '__click',
  '__submit',
  '__input',
  '__change',
  '__keydown',
  '__pointerdown',
] as const;

const POLL_INTERVAL_MS = 50;
const POST_LOAD_SETTLE_MS = 250;
const MAX_WAIT_AFTER_DCL_MS = 1800;

/**
 * Checks whether the current document is a Svelte / SvelteKit app.
 */
export function isSvelteKitPage(
  doc: Document = document,
  win: Record<string, unknown> = window as unknown as Record<string, unknown>,
): boolean {
  for (const key of Object.keys(win)) {
    if (key.startsWith('__sveltekit_')) return true;
  }

  return doc.querySelector('[class*="svelte-"]') !== null;
}

/**
 * Detects SvelteKit client mount completion.
 *
 * Primary signal: `#svelte-announcer`, which SvelteKit's root component only mounts inside
 * `onMount()` after initial SSR hydration finishes (same signal used by `nHentai Helper`).
 * Secondary fallback: Svelte 5 delegated event handler properties on interactive elements.
 */
export function isSvelteHydrationComplete(doc: Document = document): boolean {
  if (doc.getElementById(SVELTE_ANNOUNCER_ID) !== null) {
    return true;
  }

  const candidates = doc.querySelectorAll('button, a, form, input, nav, header');
  const limit = Math.min(candidates.length, 40);

  for (let i = 0; i < limit; i++) {
    const el = candidates[i] as unknown as Record<string, unknown>;
    for (const prop of SVELTE5_EVENT_PROPS) {
      if (prop in el) return true;
    }
  }

  return false;
}

/**
 * Defers DOM mutations inside Svelte-managed subtrees (such as `.gallery` cards)
 * until SvelteKit hydration has finished, avoiding `hydration_mismatch` errors.
 *
 * Passive data capture (`Response.prototype` hooks and `<script data-sveltekit-fetched>`
 * reads) still runs immediately at `document-start`.
 */
export function createHydrationGate(onReady: () => void): {
  isReady: () => boolean;
  checkNow: () => void;
  start: () => void;
} {
  let ready = false;
  let started = false;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

  const markReady = (): void => {
    if (ready) return;
    ready = true;

    if (pollTimer !== null) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
    if (fallbackTimer !== null) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }

    // Wait one animation frame so Svelte's synchronous mount flush settles cleanly.
    requestAnimationFrame(() => {
      onReady();
    });
  };

  const checkNow = (): void => {
    if (ready || document.readyState === 'loading') return;

    if (!isSvelteKitPage() || isSvelteHydrationComplete()) {
      markReady();
    }
  };

  const poll = (): void => {
    if (ready) return;

    checkNow();
    if (!ready) {
      pollTimer = setTimeout(poll, POLL_INTERVAL_MS);
    }
  };

  const armFallback = (): void => {
    if (ready) return;

    // Hard ceiling after DOMContentLoaded so badges always render even if SvelteKit internals change.
    fallbackTimer = setTimeout(markReady, MAX_WAIT_AFTER_DCL_MS);

    if (document.readyState === 'complete') {
      setTimeout(markReady, POST_LOAD_SETTLE_MS);
    } else {
      window.addEventListener(
        'load',
        () => {
          if (!ready) {
            setTimeout(markReady, POST_LOAD_SETTLE_MS);
          }
        },
        { once: true },
      );
    }
  };

  const start = (): void => {
    if (started) return;
    started = true;

    if (document.readyState === 'loading') {
      document.addEventListener(
        'DOMContentLoaded',
        () => {
          armFallback();
          poll();
        },
        { once: true },
      );
    } else {
      armFallback();
      poll();
    }
  };

  return {
    isReady: () => ready,
    checkNow,
    start,
  };
}
