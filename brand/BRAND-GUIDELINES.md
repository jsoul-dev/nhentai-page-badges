# nHentai Page Badges — Logo Guidelines

A compact usage guide for the **nHentai Page Badges** brand mark (`n + P Badge`). Designed with `logo-design-skill` for high legibility from `16 px` userscript icons and browser favicons up to GitHub README banners.

---

## 1. The Logo

- **Idea**: Mirrors nHentai's compact favicon layout — anchoring a custom geometric lowercase **n** bottom-left and placing a floating rounded **P** page-count badge pill in the top-right corner slot.
- **Versions**:
  - **Symbol**: `nhentai-page-badges-symbol-color.svg` (light bg) · `nhentai-page-badges-symbol-dark.svg` (dark bg, irradiation-thinned `n`)
  - **Small-size cut (16–24 px)**: `nhentai-page-badges-symbol-small.svg` · `nhentai-page-badges-symbol-small-dark.svg` (bolder stems, wider `P` counter)
  - **App / Userscript Icon Tile**: `variants/nhentai-page-badges-symbol-app-icon.svg` (dark `#18161F` rounded tile, safe on both light and dark UIs)
  - **Horizontal Lockup (primary)**: `nhentai-page-badges-horizontal-color.svg` · `-dark.svg` · `-adaptive.svg` (auto-adapting via `@media (prefers-color-scheme: dark)` for `<img>`-only embeds like Greasy/Sleazy Fork)
  - **Stacked Lockup**: `nhentai-page-badges-stacked-color.svg` · `-dark.svg`
  - **Wordmark Only**: `nhentai-page-badges-wordmark-color.svg` · `-dark.svg`
  - **One-Colour Variants**: `variants/*-black.svg`, `*-white.svg`, `*-mono-ed2553.svg`
  - **Web / PWA Icon Set**: `web-icons/` (`favicon.ico`, `favicon.svg`, `favicon-16/32/48.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `maskable-512.png`, `site.webmanifest`)
- **Production notes**: All master SVGs are 100% outlined vector paths with true `fill-rule="evenodd"` knockouts, zero `<text>` elements, zero filters, and zero embedded rasters.

---

## 2. Clear Space

Maintain a clear zone of **1 × `P`-badge height** (`92` units on the `256`-unit symbol grid, or `1 ×` the `n` cap-width) on all four sides around the symbol and lockups. Never crowd the mark with text, borders, or other icons.

---

## 3. Minimum Size

| Version | Screen | Print | Notes |
|---|---|---|---|
| **Horizontal lockup** | `160 px` wide | `40 mm` wide | Switch to symbol-only below `160 px` |
| **Stacked lockup** | `120 px` wide | `30 mm` wide | Ideal for social cards & square headers |
| **Symbol (standard)** | `32 px` | `8 mm` | Dashboard icons, README badges |
| **Symbol (small cut / tile)** | `16 px` | `5 mm` | Use `app-icon.svg`, `favicon.svg`, or `symbol-small*.svg` |

---

## 4. Colour Palette

### Primary
| Name | HEX | RGB | CMYK (approx.) | Pantone (approx.) | Use |
|---|---|---|---|---|---|
| **Crimson Badge** | `#ED2553` | `237, 37, 83` | `0, 96, 56, 0` | `192 C` | `[P]` badge pill, key highlights, primary CTAs |
| **Obsidian Ink** | `#18161F` | `24, 22, 31` | `75, 72, 58, 78` | `Black 6 C` | `n` glyph & wordmark on light surfaces; icon tile background |
| **Pure Paper** | `#F4F4F6` | `244, 244, 246` | `3, 2, 1, 0` | — | `n` glyph & wordmark on dark surfaces |

### Supporting UI Accents (10–15% of layout)
| Name | HEX | RGB | Use |
|---|---|---|---|
| **Void Surface** | `#0E0D12` | `14, 13, 18` | Dark-mode page backgrounds |
| **Soft Rose** | `#FF4F9A` | `255, 79, 154` | Subtle UI badges, hover highlights |

*(Pantone and CMYK values are approximations — verify against a physical swatch book before commercial print.)*

### Approved Logo / Background Pairs
- **Light backgrounds (`#FFFFFF` / light neutral)**: `*-color.svg` (Obsidian `n` + Crimson `[P]`) or `*-black.svg`
- **Dark backgrounds (`#0E0D12` / `#18161F` / GitHub Dark)**: `*-dark.svg` (irradiation-thinned Pure Paper `n` + Crimson `[P]`) or `*-white.svg`
- **Crimson backgrounds (`#ED2553`)**: `*-white.svg` only
- **Mixed / unknown backgrounds (browser tabs, Violentmonkey/Tampermonkey lists, photos)**: `variants/nhentai-page-badges-symbol-app-icon.svg` (self-contained `#18161F` rounded tile)

---

## 5. Typography

- **Logo wordmark**: Custom geometric sans constructed directly as vector paths sharing the symbol's circular counter radii, vertical stem proportions, and optical overshoots — 100% license-free and font-independent.
- **UI & Documentation**: System UI sans stack (`system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`) for zero-overhead web performance, or **Inter** (SIL Open Font License) if a bundled webfont is ever needed.

---

## 6. Don'ts

- Don't stretch, squash, skew, or rotate the mark.
- Don't recolour the `n` or `[P]` badge outside the approved palette.
- Don't add drop shadows, outer glows, gradients, or outlines.
- Don't rearrange, resize, or re-space the `n` and `[P]` badge relative to each other or to the wordmark.
- Don't place the bare light-mode or dark-mode symbol on busy photos or unknown tab backgrounds — use the rounded-tile `app-icon.svg` instead.
- Don't recreate the wordmark by typing it in a stock font.

---

## 7. Handover & Legal Note

- **Master files**: `brand/` in this repository.
- **Verification**: All master SVGs audited via `svg_audit.py` (99–100/100, zero warnings/failures) and visually checked across `16 px`–`1200 px`, reversed dark mode, and software/GitHub mockups.
- **Trademark notice**: No automated tool can grant trademark clearance. Before commercial registration, run a trademark search and reverse-image search in your target jurisdictions. This mark is designed as an independent companion userscript identifier and intentionally omits nHentai's trademarked wings.
