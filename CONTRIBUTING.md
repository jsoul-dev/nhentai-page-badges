# Contributing to nHentai Page Badges

Thank you for your interest in contributing to **nHentai Page Badges**!

## Development Setup

1. Fork and clone the repository:
   ```bash
   git clone https://github.com/jsoul-dev/nhentai-page-badges.git
   cd nhentai-page-badges
   npm install
   ```
2. Start the Vite dev server with live userscript reload:
   ```bash
   npm run dev
   ```
   Open the local URL printed by `vite-plugin-monkey` to install the dev loader in Violentmonkey or Tampermonkey.
3. Run the unit tests, type-check, and produce a production build:
   ```bash
   npm test
   npm run build
   ```

## Guidelines

- **Keep `@grant none`**: Passive `Response.prototype.json` / `.text` interception requires running directly in the page's JavaScript realm. Do not introduce `GM_*` grants or `GM_addStyle` calls.
- **Svelte 5 Hydration Safety**: Passive data capture (`Response.prototype` hooks and read-only `<script data-sveltekit-fetched>` reads) must stay at `document-start`, while DOM mutations inside `.gallery` cards must remain gated behind `src/utils/hydration.ts` so Svelte never throws `hydration_mismatch`.
- **Rate-Limit First**: Never add per-card API requests. Prefer zero-request passive extraction (SSR scripts, `/api/v2/*` responses, SvelteKit `/__data.json`, detail DOM, and cross-tab `localStorage` cache) before falling back to the cross-tab rate-limited route fetch.
- **Trusted Types / CSP Safety**: Never use `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `document.write`. Build DOM elements with `document.createElement` and `textContent`.
- **Greasy Fork / Sleazy Fork Metadata**: Do not add `@updateURL` or `@downloadURL` to `vite.config.ts` (Greasy Fork / Sleazy Fork manages script updates automatically and rejects scripts that define those headers).
- **Formatting, Tests & Types**: Run `npm run format`, `npm test`, and `npm run build` before opening a pull request.
- **Commit Messages**: Follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:`).
