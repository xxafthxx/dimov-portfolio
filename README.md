# DIMOV Portfolio

My personal portfolio: a hand-built, animation-rich static site with long-form case studies of product, web
and 3D work. It uses no framework and no build step: semantic HTML, modern CSS and vanilla JavaScript.

![Portfolio preview](docs/preview.jpg)

## Highlights

- **Scroll-driven storytelling**: parallax media layers (`data-speed`), pinned "scroll-through" browser frames,
  staggered reveals and accent colours per project
- **Case-study template** (`case-*.html` + `case-study.css` / `case-study.js`) reused across very different projects
- **Interactive 3D showroom** in Three.js (`showroom.html`). The full standalone version is in
  [porsche-718-gt4-showroom](https://github.com/xxafthxx/porsche-718-gt4-showroom).
- **Lightbox, focus-visible styles and reduced-motion handling** in a shared `polish` layer
- **Performance**: WebP and JPEG assets, lazy loading, preconnects and per-page Open Graph images

## Case studies included

| Page | Project |
|---|---|
| `case-2fit.html` | 2fit / ClubFit: fitness platform connecting trainers and athletes |
| `case-siteaudit.html` | Site Audit: automated website audit and AI redesign tool |
| `case-coalition-ledger.html` | Coalition Ledger: operations and finance system |
| `case-foundation.html` | Foundation website with a custom CMS |
| `case-bellatrix.html`, `case-pmw.html`, `case-youhodler.html` | Website and motion design work |

These describe client and commercial products. Their source code is **not** part of this repository.

## Run locally

```bash
python -m http.server 8000     # then open http://localhost:8000
```

The 3D model used by `showroom.html` is not included (see `.gitignore`), so that page shows a load error
locally unless you add `assets/models/porsche-v2-web.glb`.

## Structure

```
index.html            home: hero, selected work, principles, contact
case-*.html           case studies
showroom.html         3D showroom
assets/css            style.css (home), case-study.css, showroom.css, polish.css ...
assets/js             main.js (home interactions), case-study.js, showroom.js ...
assets/img            screenshots, Open Graph images
```

---

© xxafthxx. All rights reserved. Content, screenshots and code are published for portfolio viewing only.
