# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A single-page, static, vanilla-JS site that visualizes Nick Bostrom's **simulation hypothesis** (모의실험 가설) — written primarily in Korean. There is no build step, no package manager, no framework: open `index.html` in a browser, or serve the folder over any static HTTP server.

## Running locally

There is nothing to install. Either:

- Open `index.html` directly in a browser (file:// works for this site — no fetch/CORS dependencies), or
- Serve the directory with any static server, e.g.:
  - `python -m http.server 8000`
  - `npx serve .`

## Architecture (the big picture)

The site is a stack of full-bleed **tiles** that alternate light (parchment) and dark (near-black/void). The structure intentionally follows the Apple design language documented in `DESIGN.md` — that file is the source of truth for type, spacing, color, radius, and component grammar. Read it before editing `styles.css`.

- **`index.html`** — declarative tile stack: `global-nav` → `sub-nav` (frosted) → hero (`.hero`, void) → `§01 Trilemma` (parchment) → `§02 Recursion` (`.tile-nested`, void) → `§03 Probability` (parchment) → `§04 Quote` (`.quote-tile`, dark) → footer (parchment). Every interactive surface has a stable `id` JS hook (`hero-canvas`, `nested-canvas`, `sim-count`, `p-real`, etc.).
- **`styles.css`** — design tokens at the top (`:root` custom properties) cribbed directly from `DESIGN.md`. Tile mode classes (`.tile.light`, `.tile.parchment`, `.tile.dark`, `.void`, `.quote-tile`, `.tile-nested`) switch the surface; type ladder classes (`.t-hero-display`, `.t-display-lg`, …) apply Apple-tight tracking at display sizes. The single `--product-shadow` token exists but is **only** applied to product-class imagery — never to cards, buttons, or text.
- **`main.js`** — page-level effects: hero matrix-rain canvas (constrained to `.hero`, pauses on `visibilitychange` *and* when the hero scrolls out of view via `IntersectionObserver`), the universal `.reveal → .reveal.in` scroll-reveal observer, smooth-scroll for anchor links, and the random `seed` id in the hero meta.
- **`simulation.js`** — two interactive widgets:
  1. **Nested universes fractal zoom** on `#nested-canvas`. A virtual camera continuously zooms into the central child of the current "universe" (1 central child + 6 hex-ring children per parent). When the central child fills the view, it is **promoted** to root (`zoom /= RESET_AT`, `depth++`) and a fresh layer spawns beneath. Clicking on the canvas finds the nearest child slot and redirects the camera toward it. Speed buttons swap `zoomRateKey`. Per-universe rotation is seeded deterministically (`rotForPath(pathDepth, slotIdx)`) so each layer looks distinct but stable across redraws.
  2. **Probability calculator**: `P(real) = 1 / (1 + N)`, with `N = 10^slider` (slider range 0–9).

Both JS files load as classic scripts at end of `<body>`. No bundler, no modules, no deps.

### Key conventions worth knowing before editing

- **The design system is `DESIGN.md`.** Use existing tokens (`--primary`, `--tile-1`, `--r-pill`, `--s-section`) — don't inline hex or px-spacing. Don't introduce a second accent color; every "click me" signal is Action Blue (`--primary` on light, `--primary-on-dark` on dark).
- **No decorative chrome.** No drop shadows on cards/buttons/text, no decorative gradients (the hero vignette is atmospheric, not decorative; the quote-tile blue glow is the one exception, used as photography-substitute). Elevation comes from surface-color change, not borders or shadows.
- **Tile padding** is `--s-section` (80px) on desktop, `48px` on small phone. Tiles touch edge-to-edge with 0 gap — the color change *is* the divider.
- **Pill radius** (`--r-pill`) is reserved for primary CTAs, secondary "ghost" pills, and slider thumbs. **Card radius** (`--r-lg`) is for utility cards. Don't mix grammars.
- **Scroll reveal selectors** are defined in `main.js`. Add new selectors to the list to opt new elements in.
- **Korean content first.** The matrix rain glyph set in `main.js` mixes Hangul, katakana, latin, digits, math symbols — keep this mix when extending. Pure-ASCII rain reads as generic Matrix tribute and loses the connection to the content.
- **Performance:** `main.js` pauses the hero canvas via both `visibilitychange` and `IntersectionObserver` on `.hero`. The nested fractal canvas clamps `devicePixelRatio` to 2 and culls universes with radius < 0.6 px or fully off-screen. Preserve these guards when editing canvas code.
- **Fractal zoom math:** `CENTRAL_R_REL` (currently 0.22) and `RESET_AT` (= 1/CENTRAL_R_REL ≈ 4.55) are coupled — if you change the central child's size relative to its parent, also update `RESET_AT` so the promotion to root happens exactly when the central child fills the parent's old radius. Otherwise the zoom will "pop" instead of feeling continuous.

## Content source

The Korean-language text on the trilemma cards is paraphrased from the Korean Wikipedia article on the simulation hypothesis (linked in the references section at the bottom of the page). The quote attributed to Bostrom is from *Are You Living in a Computer Simulation?* (2003).
