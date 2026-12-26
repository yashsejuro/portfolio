# Yash Divate’s portfolio

The React app hosts a local adaptation of ThreeUI’s Kibori landing page. See [the source archive](vendor/kibori/README.md) for the exact revision and asset provenance.

## Run locally

From this directory in PowerShell, with the dependencies installed, use `npm.cmd run dev` for development. For a production preview, run `npm.cmd run build` and then `npm.cmd run preview -- --host 127.0.0.1`. Serve the output from the root of the origin because the source uses absolute paths.

## Edit and test

- Edit the portfolio text, project details and profile links in `src/portfolio/content.html`.
- Chapter order and navigation are defined in `src/portfolio/index.js`, `navigation.js` and `controls.js`. Use the header, chapter index, arrows, Home or End. The mobile menu, scroll wheel and touch gestures share the same reading positions.
- The Vite configuration calls `scripts/assemble.mjs`. It checks the archived source hashes and all 17 assets before assembling `public/landing-pages/kibori.html`. Changes made directly to the generated document will be overwritten.
- Run `npm.cmd run build` followed by `npm.cmd test`. The checks use an existing Chrome or Edge with a temporary profile and a localhost preview. Set `CHROME_PATH` to the executable if it is outside the standard locations. Screenshots go to `test-results/`.

## Rendering

The original 3D scene requires Three.js. This build omits its preload and module, and uses no ThreeUI package. The first pattern comes from the original first chapter’s Asanoha geometry and miter calculations. A small local point class supports those calculations. Canvas draws the resulting polygons once per viewport size. The alternating wave pattern in `src/portfolio/relief.js` uses the second chapter's Seigaiha shader. The browser shades one repeating patch and reuses it during each transition. A Canvas 2D version handles browsers without WebGL.

The site uses the source’s letter positioning, scroll timeline, fire shading, chapter masks, veil and paper effects. The wooden key in the hero uses a local Canvas 2D projection, including its grain, inlay and brass coil, in `src/portfolio/sculpture.js`. GSAP handles the opening, key movement, navigation and mobile menu.

Reduced motion skips the animation timeline, gliding, parallax and animated fire. If WebGL is unavailable or has a major performance caveat, chapter transitions use a lightweight CSS highlight. If JavaScript is disabled, Vite supplies a static reading view with all eight chapters and both social links from the same source. The portfolio requires no hosted fonts, external scripts, stock imagery, or project screenshots.
