<p align="left">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/nhentai-page-badges-horizontal-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="assets/brand/nhentai-page-badges-horizontal-color.svg" />
    <img alt="nHentai Page Badges" src="assets/brand/nhentai-page-badges-horizontal-color.svg" width="320" />
  </picture>
</p>

# nHentai Page Badges

**Adds clean page-count badges (`123P`) to nHentai gallery cards using zero-overhead passive extraction, Svelte 5 hydration safety, and cross-tab rate-limit protection.**

[![Version](https://img.shields.io/badge/version-5.0.0-ed2553?style=flat-square)](https://sleazyfork.org/en/scripts/614001-nhentai-page-badges)
[![Sleazy Fork](https://img.shields.io/badge/Sleazy%20Fork-recommended-670000?style=flat-square)](https://sleazyfork.org/en/scripts/614001-nhentai-page-badges)
[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-direct%20install-2563eb?style=flat-square)](https://jsoul-dev.github.io/nhentai-page-badges/)
[![CI](https://github.com/jsoul-dev/nhentai-page-badges/actions/workflows/ci.yml/badge.svg)](https://github.com/jsoul-dev/nhentai-page-badges/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-10b981?style=flat-square)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square)](https://www.typescriptlang.org/)
[![Vite + Monkey](https://img.shields.io/badge/built%20with-vite--plugin--monkey-8b5cf6?style=flat-square)](https://github.com/lisonge/vite-plugin-monkey)
[![Trusted Types Safe](https://img.shields.io/badge/CSP-Trusted%20Types%20Safe-06b6d4?style=flat-square)](#architecture--development)

Built specifically for nHentai's SvelteKit + `/api/v2/` frontend — **zero runtime dependencies**, **zero `innerHTML` usage**, and **`@grant none`** so passive response hooks run directly in the page's own JavaScript realm without triggering extra API traffic.

---

## Installation

1. Install a userscript manager ([Violentmonkey](https://violentmonkey.github.io/) recommended; also compatible with [Tampermonkey](https://www.tampermonkey.net/)).
2. **Recommended — [Install via Sleazy Fork](https://sleazyfork.org/en/scripts/614001-nhentai-page-badges)**: no login required for adult scripts (unlike Greasy Fork), with automatic webhook updates.
3. Open nHentai — page-count badges appear automatically in the top-right corner of every gallery card.

### Alternative Install Mirrors (all auto-update)
- **[GitHub Pages (Direct Install)](https://jsoul-dev.github.io/nhentai-page-badges/)** — 1-click install directly from `install.user.js` with lightweight `.meta.js` automatic updates (no third-party site needed).
- **[Greasy Fork](https://greasyfork.org/en/scripts/614001-nhentai-page-badges)** — identical script and webhook sync; requires a Greasy Fork login with adult content enabled.
- **[GitHub Releases](https://github.com/jsoul-dev/nhentai-page-badges/releases)** — versioned release archives and changelogs.

---

## Features

- **Zero-Request Passive Extraction**: Captures gallery page counts from nHentai's own `/api/v2/*` responses, SvelteKit `/__data.json` (`devalue` flat-pool) payloads, and `<script data-sveltekit-fetched>` SSR tags without sending additional API calls.
- **Svelte 5 Hydration Safe**: Runs passive capture immediately at `document-start`, but defers inserting badges into `.gallery` cards until Svelte 5 hydration finishes — preventing `hydration_mismatch` warnings and working cleanly alongside other scripts like [nHentai Helper](https://gitlab.com/Tsuk1ko/nhentai-helper).
- **Cross-Tab Persistent Cache**: Stores up to 2,000 gallery page counts in `localStorage` for 14 days, merges concurrent writes across tabs without clobbering, and syncs live via `storage` events (preserves v4.0/v4.1 cache keys).
- **Cross-Tab Rate-Limit Protection**: Coordinates any fallback route fetch across all open nHentai tabs using a shared conservative budget, passive `429`/`403` backoff detection, exponential backoff, full `Retry-After` (seconds + HTTP-date) support, and background-tab visibility gating.
- **Event-Driven SPA Support**: Tracks SvelteKit client-side navigation via `popstate`, the Chromium Navigation API (`navigatesuccess`), and DOM mutations — no background `setInterval` polling.
- **Responsive Badge Styling**: Clean, non-intrusive `123P` badge positioned in the top-right corner of `.gallery` cards with mobile breakpoint sizing and Svelte DOM-reuse resilience.

---

## How It Avoids Rate Limits

Page counts are resolved strictly from cheapest to most expensive:

1. **SvelteKit SSR payloads (`<script data-sveltekit-fetched>`)** — read passively during initial load before SvelteKit removes them (0 requests).
2. **Passive response hooks (`/api/v2/*`, `/api/gallery/*`, `/__data.json`)** — observes `Response.prototype.json` and `Response.prototype.text` on same-origin responses while skipping non-gallery endpoints (`/api/v2/config`, `/api/v2/zones`, `/api/v2/notifications`) (0 extra requests).
3. **Gallery detail harvesting & cross-tab cache** — opportunistically reads page counts from `/g/<id>/` pages and shares cached entries across all open tabs in real time (0 requests).
4. **Cross-tab rate-limited HTML fallback** — only fires if visible gallery cards on the active tab still lack cached counts:
   - Never runs in backgrounded (`document.hidden`) tabs
   - Shares a single `localStorage` budget across all tabs (max 6 requests / 60s, minimum 5s interval)
   - Immediately backs off globally if nHentai's own API returns `429` or `403`
   - Applies exponential backoff (`60s` → `120s` → … up to `10m`) and honors both numeric and HTTP-date `Retry-After` headers
   - Reuses the browser HTTP cache (`cache: 'force-cache'`) and deduplicates hash-normalized routes in `sessionStorage`

---

## Greasy Fork / Sleazy Fork Auto-Sync Setup

Because this repository publishes clean, unminified bundles to the `dist` branch via [publish.yml](.github/workflows/publish.yml) and omits `@updateURL` / `@downloadURL`, it is ready for Greasy Fork / Sleazy Fork auto-sync out of the box:

- **Script sync URL**: `https://raw.githubusercontent.com/jsoul-dev/nhentai-page-badges/dist/nhentai-page-badges.user.js`
- **Additional info (README) sync URL**: `https://raw.githubusercontent.com/jsoul-dev/nhentai-page-badges/main/README.md`
- **Auto-sync**: Enable the Greasy Fork / Sleazy Fork GitHub webhook on your repository so every release tag (`v*`) updates automatically.

---

## Architecture & Development

Written in strict TypeScript and modular CSS, bundled with **Vite** and **`vite-plugin-monkey`**:

```text
src/
├── main.ts                  # Bootstrap, event-driven SPA navigation & MutationObserver
├── const.ts                 # Selectors, storage keys, cache & rate-limit budgets
├── typings/                 # Shared TypeScript interfaces
├── state/
│   ├── pageCache.ts         # Persistent page-count cache with cross-tab merge & sync
│   └── routeCache.ts        # Session route deduplication with hash-normalized URLs
├── extractors/
│   ├── payload.ts           # Gallery count extraction (API JSON + SvelteKit devalue pools)
│   ├── sveltekitScripts.ts  # <script data-sveltekit-fetched> parser
│   └── detailPage.ts        # Zero-request /g/<id>/ detail page harvester
├── network/
│   ├── responseHooks.ts     # Passive Response.prototype.json/.text hooks
│   ├── rateLimiter.ts       # Cross-tab shared rate limiter & exponential backoff
│   └── routeFallback.ts     # Visibility-gated, single-flight HTML fallback
├── ui/
│   └── badges.ts            # rAF-batched badge rendering with Svelte DOM reuse support
├── utils/
│   └── hydration.ts         # Svelte 5 hydration gate (prevents hydration_mismatch warnings)
└── styles/
    ├── badge.css            # Responsive badge styles
    └── index.ts             # @grant none compatible <style> injector
```

### Commands

```bash
# Install dependencies
npm install

# Start Vite dev server (live reload in Violentmonkey)
npm run dev

# Run unit tests
npm test

# Type-check & build dist/nhentai-page-badges.user.js + .meta.js
npm run build

# Type-check only / format source files
npm run typecheck
npm run format
```

---

## Credits

- Thanks to [Tsuk1ko](https://gitlab.com/Tsuk1ko) for [nHentai Helper](https://gitlab.com/Tsuk1ko/nhentai-helper) and the `#svelte-announcer` SvelteKit hydration-readiness pattern that keeps both userscripts running cleanly side-by-side without hydration mismatches.

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before submitting a pull request.

## License

Released under the [MIT License](LICENSE).
