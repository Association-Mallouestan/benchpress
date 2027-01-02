# Benchpress

Benchpress is a static site builder layer on top of [11ty](https://www.11ty.dev/) designed for clean CI/CD builds and non-technical content workflows (such as exporting Google Docs to Markdown). It strictly separates a site into five directories:

- `content/` — Markdown pages, articles, events, and media
- `config/` — YAML configuration, collection mappings, and virtual resources (preloaded by Benchpress)
- `data/` — YAML site data exposed to templates via Eleventy's native data cascade
- `components/` — Reusable, self-contained UI blocks (`.pug`, `.scss`, `.js`), optionally overridden in `theme/_includes/components/`
- `theme/` — Pug layouts, design tokens, styles, scripts, static assets, and optional component overrides

Compiled output (HTML, CSS, JS, sitemap, `robots.txt`, and optional service worker) is written exclusively to `_site/`.

Benchpress 1.0.0 is the first stable release. See the [version 1 compatibility contract](docs/version-1.md).

## Features

- **Unified components** usable from both Markdown (` ```component ` YAML blocks) and Pug layouts (`helpers.component`), with shared globals and isolated page context
- **Front-end asset bundling** powered by `esbuild` and `sass`, with filename-based JS splitting (`main.js`, named bundles, and standalone `*.chunk.js`) and pluggable external style pipelines (Tailwind v4, UnoCSS, PostCSS, etc.)
- **Config-driven pages and collections** with page-only mappings, automatic listings, filtered `collectionViews`, `dateSplit`, generic `groupBy` archives, passthrough copy, and external virtual resources
- **Centralized YAML data loading** with live watching via Eleventy's native data cascade
- **Built-in site essentials**: `sitemap.xml`, configurable `robots.txt`, `404.html`, draft filtering, and optional service worker caching

## Documentation

- **[Read the Benchpress documentation online](https://association-mallouestan.github.io/benchpress-docs/)**
- [Getting started with Docker](docs/getting-started-docker.md) — clone the Benchpress Plate and run it using the public Benchpress image
- [Understanding the folder structure](docs/folder-structure.md) — find your way around a Benchpress Plate site
- [Configuration & Data](docs/configuration.md) — `config/main.yml`, `config/mappings/`, `config/virtual.yml`, `data/`, `robots.txt`, `pageNotFound`, and front-end caching
- [Version 1 compatibility](docs/version-1.md) — supported site mappings, legacy config aliases, and the 1.x compatibility policy
- [Collection Views](docs/collection-views.md) — define named filtered collections, listing pages, and date-aware views
- [Components](docs/components.md) — folder structure, lookup order, Markdown & Pug usage, and the `props` / `ctx` context contract
- [Front-end Assets](docs/3-assets.md) — JS bundling rules, SCSS compilation, minification, and external style pipelines (Tailwind, UnoCSS)

## Development

From a site directory (e.g. `benchpress-plate`):

```sh
./dev.sh
```

Site development scripts pull the public `ghcr.io/association-mallouestan/benchpress:main` image before starting. Pushes to the Benchpress `main` branch publish updated images automatically; no GHCR login is needed to pull it.

The dev server runs at `http://localhost:8080` and watches Eleventy templates, `config/`, Sass/style pipelines, and JS bundles.

When running directly inside the Benchpress directory:

- `npm run dev` — starts style watcher, script watcher, and Eleventy dev server
- `npm run build` — runs `eleventy && npm run styles && npm run scripts`
- `npm test` — runs unit tests and a full site-build smoke test using a fixture site
- `npm run styles` / `npm run styles:watch` — compiles SCSS + configured `styles.pipelines` to `_site/assets/theme/css/`
- `npm run scripts` / `npm run scripts:watch` — bundles/minifies JS to `_site/assets/theme/js/`

## Build the Docker image

Build or refresh the shared local image from the root of the Benchpress repository:

```sh
./build.sh
```

The site build and development scripts pull the published `ghcr.io/association-mallouestan/benchpress:main` image by default. Set `IMAGE_NAME` to pull a different GHCR image. This local build script remains available for testing Benchpress image changes before publishing.

All five input directories (`content`, `config`, `data`, `components`, `theme`) can be mounted **read-only** because Benchpress writes all generated assets to `_site/`:

```sh
mkdir -p _site
docker run --rm --user "$(id -u):$(id -g)" \
  -e SITE_URL=https://example.com \
  -v "$PWD/content:/app/content:ro" \
  -v "$PWD/config:/app/config:ro" \
  -v "$PWD/data:/app/data:ro" \
  -v "$PWD/components:/app/components:ro" \
  -v "$PWD/theme:/app/theme:ro" \
  -v "$PWD/_site:/app/_site" \
  benchpress
```

On Fedora / SELinux systems, add `:Z` to volume mounts (e.g. `:ro,Z` and `:Z`).

> If a site uses external CLIs in `styles.pipelines` (such as `@tailwindcss/cli`), those tools must be available in the container environment when building inside Docker.

### Environment variables

| Variable | Default | Description |
| --- | --- | --- |
| `SITE_URL` | `main.siteUrl` or `http://localhost/` | Site origin used for canonical URLs and sitemap |
| `SITE_BASE_PATH` | `main.basePath` or `/` | Base path prefix used by `helpers.withBase` |

## Publish the Docker image

Every push to `main` builds and publishes the public image to GHCR with `main` and `sha-<commit>` tags. Pushes to the `nightly` branch publish `nightly` and `sha-<commit>` tags. Neither branch moves `latest`. To publish a release, push a Git tag such as `v1.2.3`; the image is tagged `1.2.3`, `1.2`, `1`, and `latest`. The exact version is stable, the major/minor aliases track newer compatible releases, and `latest` follows the newest stable release. You can also run **Publish Docker image** manually in GitHub Actions and enter a custom tag. Publishing uses the repository's `GITHUB_TOKEN` (no registry secret is needed). Other repositories can pull the image anonymously.

## Future work (outside the v1 contract)

- [ ] Improve `.mjs` support
- [ ] YAML to front-end JS injection
- [ ] Component schemas & declarative data binding
- [ ] Update `benchpress-plate` starter template
