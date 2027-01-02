# Benchpress 1.0.0

Benchpress 1.0.0 is the first stable release of the site-building interface. This page records what a site can rely on and how older configurations are handled.

## Supported mapping types

- **Page-only rendering mappings** use `source`, with optional `layout` and `permalink`. They render content without registering a collection.
- **Collection rendering mappings** add a `collection` and may use collection features such as sorting, listings, `collectionViews`, `dateSplit`, and `groupBy`.
- **Passthrough mappings** copy a `source` to a configured `destination`; they are not added to rendered collections.

See [Configuration & Data](configuration.md) for examples and option details.

## Configuration compatibility

CamelCase is the canonical spelling for Benchpress options. Known v0 kebab-case spellings are normalized for compatibility, including site settings, mapping options, collection listing options, and cache options. Existing `tagListing` and `folderListing` settings map to `groupBy.tags` and `groupBy.folders`; legacy kebab-case collection-view names map to their camelCase equivalents. Components accept both `fromData` and the earlier `from-data` prop.

New sites should use the documented camelCase names and `groupBy`. User content fields are not renamed as configuration. Unknown or misspelled options may be ignored, while invalid YAML and malformed required settings fail the build.

## Compatibility policy

The documented v0 aliases and supported mapping behavior remain available throughout the 1.x line. Removing a supported alias or changing a documented configuration contract requires a major version. Minor releases add backward-compatible features; patch releases contain compatible fixes.

## Release verification

Run `npm test` before publishing. The suite includes a full fixture build that checks page-only rendering, collection and `groupBy` output, passthrough assets, sitemap and robots generation, and compiled CSS and JavaScript. The Docker image workflow runs this suite before publishing.

Push a Git tag such as `v1.2.3` to publish a release image. GHCR receives `1.2.3` (the exact release), `1.2` (latest patch in that minor line), `1` (latest release in that major line), and `latest` (latest stable release). Pushes to `main` publish `main` and commit-SHA tags; pushes to the `nightly` branch publish `nightly` and commit-SHA tags. Neither branch moves `latest`. The major alias means users pinned to `1` remain on the 1.x series when a future 2.x release updates `latest`.
