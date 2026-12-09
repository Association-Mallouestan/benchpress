# Benchpress

Benchpress does a lot of the heavy lifting to get up and running with [11ty](https://www.11ty.dev/). It currently uses pug and scss/sass but plans to expand to the other supported 11ty languages. Benchpress is designed to run easily in CI/CD workflows namely by a strict seperation of concerns. It seperates the content, theme, and config to make it modular and flexible. It can build static website from various sources like google docs files, external gits, and custom sources.

It provides the following:

- A front service worker based caching bootstrapper
- Components usable in the layout files **but also in the markdown files exclusively with native markdown**
- Automatic listings for collections
- Native tag (and tag listing) and folder (and folder listing) support
- Sitemap generation
- Native mjs support

It makes it easy to deploy static sites.

> The project is in early stages 

## Roadmap

- [ ] improve mjs support
- [ ] YML to front js injection
- [ ] seperation of concerns on the component end

## Development

The development image runs Eleventy and watches the theme's Sass files. From the
Alpha site directory, start it with:

```sh
./dev.sh
```

The site is served at `http://localhost:8080`. For a project running directly in
the Benchpress directory, `npm run dev` starts the same server and
`npm run styles:watch` runs only the Sass watcher.

## Build with Docker

Build the image from the repository root:

```sh
docker build -t benchpress .
```

Run a build using local directories in place of the image defaults. The theme mount
is writable because the styles step generates `theme/assets/css/style.css`; the
other inputs can be read-only. The generated site is written to the local `_site`
directory.

```sh
mkdir -p _site
docker run --rm --user "$(id -u):$(id -g)" \
  -e SITE_URL=https://example.com \
  -v "$PWD/content:/app/content:ro" \
  -v "$PWD/config:/app/config:ro" \
  -v "$PWD/theme:/app/theme" \
  -v "$PWD/_site:/app/_site" \
  benchpress
```

or on fedora

```sh
mkdir -p _site
docker run --rm --user "$(id -u):$(id -g)" \
  -e SITE_URL=https://example.com \
  -v "$PWD/content:/app/content:Z" \
  -v "$PWD/config:/app/config:Z" \
  -v "$PWD/theme:/app/theme":Z \
  -v "$PWD/_site:/app/_site":Z \
  benchpress
```


The bind mounts replace their corresponding directories in the image. `SITE_URL`
is optional and defaults to `http://localhost/`.

## Publish the Docker image

In GitHub Actions, run **Publish Docker image** with **Run workflow** and enter
the image tag to publish. The workflow builds the source on the selected branch
and pushes `ghcr.io/association-mallouestan/benchpress:<tag>` to GitHub Container
Registry. It authenticates with the workflow's `GITHUB_TOKEN`.

Event mappings can set `date-split` to a date field and add a `past-listing`.
The primary listing then contains events dated today or later; the past listing
contains earlier events, newest first. Both event listings are grouped by month.

Collection mappings can set `sortBy` to a data field and `sortOrder` to `asc` or
`desc` (ascending is the default). Date fields are sorted chronologically.