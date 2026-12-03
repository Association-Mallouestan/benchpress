# Benchpress

Benchpress builds a static site from the `content`, `config`, and `theme` directories.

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
