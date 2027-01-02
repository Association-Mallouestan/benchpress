---
title: "Getting started with Docker"
folders:
  - getting-started
---

The quickest way to try Benchpress is to clone the [Benchpress Plate](https://github.com/Association-Mallouestan/benchpress-plate), a starter site with sample content and a ready-to-use theme. You do not need to clone or build Benchpress itself: the plate's scripts pull the public Benchpress image from GitHub Container Registry (GHCR).

## Prerequisites

- Git
- Docker Desktop, Docker Engine, or another Docker-compatible runtime, running locally
- Node.js and npm, to install the plate's theme dependencies

Check that Docker is available:

```sh
docker --version
docker info
```

## Clone the plate and start the dev server

```sh
git clone --recurse-submodules https://github.com/Association-Mallouestan/benchpress-plate.git my-site
cd my-site
npm ci
./dev.sh
```

Cloning with `--recurse-submodules` fetches the shared docs theme used by the Plate. If you already cloned without it, run `git submodule update --init --recursive` from the site directory.

`npm ci` installs the plate's Tailwind dependencies. `dev.sh` pulls `ghcr.io/association-mallouestan/benchpress:main` and starts the site at [http://localhost:8080](http://localhost:8080). The image is public, so no GHCR login is needed. The development server watches the site's content, configuration, theme, and components.

Stop the server with `Ctrl+C`.

## Make the site your own

- Add or edit Markdown pages and collection items in `content/`.
- Change site settings and collection routes in `config/`.
- Add site-wide YAML values in `data/`.
- Customize layouts, styles, scripts, and assets in `themes/`.
- Add reusable UI blocks in `components/`.

The plate's `config/main.yml` selects its theme. The site scripts use Docker bind mounts, so your changes stay in the cloned project; the container does not copy your project into the Benchpress image.

## Build the static site

After installing dependencies, run:

```sh
SITE_URL=https://example.org ./build.sh
```

`build.sh` pulls the same public Benchpress image and writes the generated site to `_site/`. Set `SITE_URL` to the final site origin; set `SITE_BASE_PATH` too if the site will be hosted below a path:

```sh
SITE_URL=https://example.org SITE_BASE_PATH=/my-site/ ./build.sh
```

The output in `_site/` can be deployed to GitHub Pages or another static host.

## Troubleshooting

- **Docker daemon unavailable:** start Docker Desktop or the Docker service, then retry `docker info`.
- **Port 8080 is already in use:** stop the other service using that port before running `./dev.sh`.
- **Tailwind command not found:** run `npm ci` in the plate directory and retry.
- **GHCR pull fails:** confirm the public `ghcr.io/association-mallouestan/benchpress:main` image is reachable with `docker pull ghcr.io/association-mallouestan/benchpress:main`.

See [Configuration & Data](../configuration/) to learn how the plate's YAML files control Benchpress.
