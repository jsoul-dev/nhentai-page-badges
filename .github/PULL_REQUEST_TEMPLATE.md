## Summary

<!-- Briefly describe what this pull request changes and why. -->

## Changes

-

## Verification

- [ ] `npm test` passes
- [ ] `npm run build` succeeds without TypeScript or Vite errors
- [ ] `npm run format` has been run on modified files
- [ ] Preserves `@grant none` (no `GM_*` APIs or `GM_addStyle`) and omits `@updateURL` / `@downloadURL` in `vite.config.ts`
- [ ] Svelte 5 hydration safe — `.gallery` DOM mutations remain gated behind `src/utils/hydration.ts` (no `hydration_mismatch` warnings)
- [ ] Rate-limit first — no per-card API requests; respects passive extraction and shared cross-tab rate-limit/backoff rules
- [ ] Trusted Types / CSP safe — no `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `document.write`
- [ ] Tested on `nhentai.net` across routes (Home, Search/Tag, `/g/<id>/` detail, and SPA navigation) in Violentmonkey and/or Tampermonkey
- [ ] Updated `CHANGELOG.md` (if user-facing)
