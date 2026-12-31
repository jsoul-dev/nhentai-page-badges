import { UI_IDS } from '@/const';
import badgeCss from './badge.css?inline';

/**
 * Injects badge styles without relying on `GM_addStyle` so `@grant none` is preserved.
 * Safe to call at `document-start` and again on `DOMContentLoaded`.
 */
export function injectStyles(): void {
  if (document.getElementById(UI_IDS.styleId)) return;

  // Append strictly to `<head>` so we never disturb Svelte's hydration container in `<body>`.
  const head = document.head;
  if (!head) return;

  const style = document.createElement('style');
  style.id = UI_IDS.styleId;
  style.textContent = badgeCss;
  head.appendChild(style);
}
