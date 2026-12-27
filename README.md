# Yash Divate — Portfolio

An interactive portfolio rendered live by a WebGL2 painting engine (`painting/js/`) adapted from [Paint_Brush_Portfolio](https://github.com/Ravi-paribrajak/Paint_Brush_Portfolio) (MIT License, see [painting/LICENSE](painting/LICENSE)). It features 3D paintbrushes, section washes, a project gallery viewer, an interactive portrait easel, and a flat fallback for reduced-motion or non-WebGL browsers.

## Run locally

From this directory, with dependencies installed:

- Development server: `npm run dev`
- Production build: `npm run build` (outputs to `dist/`)
- Production preview: `npm run preview -- --host 127.0.0.1`
- Browser checks: `npm test` (runs `scripts/check.mjs` against `vite preview` and writes screenshots to `test-results/`)

## Structure

- `index.html` — Page structure, copy, project cards, timeline, and contact links
- `vite.config.mjs` — Vite configuration (`base: "./"`, `publicDir: "painting"`)
- `painting/css/style.css` — Layout, typography, responsive rules, and `.flat` fallback styles
- `painting/js/` — Painting engine (`paint.js`, `brushes.js`, `crew.js`, `letters.js`, `sunset.js`, `sound.js`, `gallery.js`, `content.js`, `main.js`)
- `src/enhance.js` — Selective GSAP enhancements for modal transitions, interactive controls, and `.flat` fallback reveals (respects `prefers-reduced-motion`)
- `painting/fonts/` & `painting/media/` — Self-hosted fonts, WebP paint/pencil textures, ClubEvents videos, and résumé PDF
- `scripts/check.mjs` & `scripts/browser.mjs` — Headless Chrome/Edge CDP verification suite
