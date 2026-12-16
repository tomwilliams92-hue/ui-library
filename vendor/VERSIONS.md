# Vendored libraries

Demos load these by relative path (`../../vendor/...`), never from a CDN.
Pinned once; change a version only on purpose and re-run `node check_items.mjs`.

| Library | Version | Files | Licence |
|---|---|---|---|
| GSAP (core + all plugins) | 3.15.1 | `gsap/*.min.js` (UMD: `window.gsap`, `window.ScrollTrigger`, `window.SplitText` ...) | GSAP Standard Licence, https://gsap.com/standard-license (free, including the former Club plugins) |
| Lenis | 1.3.30 | `lenis/lenis.min.js` (UMD: `window.Lenis`), `lenis/lenis.css` | MIT, `lenis/LICENSE` |
| Three.js | 0.187.0 | `three/three.module.js` + `three/three.core.js` (ES module: `import * as THREE from "../../vendor/three/three.module.js"`) | MIT, `three/LICENSE` |
| Plus Jakarta Sans | n/a | `fonts/plus-jakarta-sans.woff2` | SIL OFL, `fonts/OFL.txt` |

Source: npm registry tarballs (`npm pack`), 2026-12-16.
