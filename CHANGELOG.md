# Changelog

All notable changes to **nHentai Page Badges** are documented in this file.

## [5.0.1] - 2026-12-31

### Added
- Added the custom **n + P Badge** brand icon embedded directly as a zero-network `data:image/svg+xml` `@icon` header for Violentmonkey and Tampermonkey.
- Added dark/light adaptive brand lockups, web icons, and brand guidelines (`assets/brand/`), and wired favicons and header branding into the GitHub Pages install page and README.

## [5.0.0] - 2026-12-31

### Added
- Major modular TypeScript + Vite (`vite-plugin-monkey`) architecture for **nHentai Page Badges** with automated Sleazy Fork / Greasy Fork webhook sync and changelog-driven GitHub Releases.
- Upgraded SvelteKit hydration gate to wait for `#svelte-announcer` (matching `Tsuk1ko/nhentai-helper`) for zero `hydration_mismatch` warnings when running alongside other userscripts.

### Changed
- Removed direct external `nhentai.net` URLs from documentation and unit test fixtures (keeping only the required userscript `@match` rule).

## [4.2.0] - 2026-12-31

### Added
- Renamed project and userscript to **nHentai Page Badges** (`nhentai-page-badges`) and refactored the monolithic script into a modular strict TypeScript + CSS project built with Vite and `vite-plugin-monkey`.
- Added Svelte 5 hydration readiness gate (`src/utils/hydration.ts`) so passive data capture runs at `document-start` while badge DOM writes wait until hydration completes, eliminating `hydration_mismatch` errors and ensuring clean coexistence with `nHentai Helper`.
- Added passive SvelteKit `/__data.json` (`devalue` flat-pool) extraction alongside `/api/v2/` response interception.
- Added zero-request gallery detail page (`/g/<id>/`) page-count harvesting.
- Added cross-tab shared rate-limit coordination (`localStorage`), passive `429`/`403` backoff detection on nHentai's own API responses, exponential backoff on consecutive rate limits, and full `Retry-After` (seconds + HTTP-date) support.
- Added cross-tab `localStorage` merge-on-flush and live `storage` event sync so concurrent tabs never overwrite each other's cached page counts.
- Added visibility gating (`document.hidden` tabs never dispatch fallback HTML fetches) and hash-normalized route cache keys.
- Added Node unit test suite (`npm test`) and automated GitHub Actions CI, `dist` branch publishing, and GitHub Release workflows.

### Changed
- Replaced the 200ms `setInterval` URL poller with event-driven `popstate`, Chromium Navigation API (`navigatesuccess`), and mutation-driven route checks.
- Skipped non-gallery `/api/v2/` endpoints (`/api/v2/config`, `/api/v2/zones`, `/api/v2/notifications`) in response hooks.
- Preserved `nhpc_page_count_cache_v40` and `nhpc_page_count_route_cache_v40` storage keys and `@namespace` for seamless upgrades from v4.0/v4.1.

### Fixed
- Prevented pagination wrapper objects containing `num_pages` alongside an unrelated `id` (with `per_page`/`results`) from being mis-cached as gallery page counts.
- Restricted `<style>` injection strictly to `document.head`.

## [4.1.1] - 2026-12-31

### Added
- Initial single-file userscript with `<script data-sveltekit-fetched>` parsing, passive `Response.prototype.json`/`.text` `/api/v2/` hooks, throttled HTML fallback, and `localStorage` page-count caching.
