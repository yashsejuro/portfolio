# Kibori source archive

The [registered source bundle](https://threeui.com/source-code/kibori-landing-page.json) contains the original component, shared CSS, file metadata and asset hashes for revision `1069c18c353d`. The companion `kibori.html.txt` is the original [canonical document](https://threeui.com/landing-pages/kibori.html) with the hosted asset URLs restored to their registered local paths and the two injected image CORS attributes removed. Its SHA-256 matches the registered file exactly. These are reference files outside the site's public directory.

The local app uses the registered stylesheet, an adapted React wrapper, and a generated version of the document. The original Three.js module and preload are excluded from the generated site. The source archive retains the unmodified scene code, including the cannon-es license. See `scripts/assemble.mjs` for the extracted sections.

