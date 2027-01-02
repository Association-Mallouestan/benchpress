---
title: "Configuration & Data"
folders:
  - site-building
---

Benchpress preloads site configuration from `config/` (watched automatically during `npm run dev`), while template data in `data/` is loaded recursively through Eleventy's native data cascade (`dir.data: "../data/"`).

Use camelCase for Benchpress configuration option names. Known legacy kebab-case option names are normalized for compatibility; unknown or misspelled names are not rejected and may be ignored. User-defined content fields—including fields in `data/` and `config/virtual.yml`—are data, not Benchpress option names, and retain their original names.

For example, rename `site-url` to `siteUrl`, `base-path` to `basePath`, `date-timezone` to `dateTimezone`, `404-page` to `pageNotFound`, `front-caching` to `frontCaching`, `collection-views` to `collectionViews`, `date-split` to `dateSplit`, `group-by` to `groupBy`, `passthrough-copy` to `passthroughCopy`, and `index-as-root` to `indexAsRoot`. Nested options follow the same convention (`anteListing`, `postListing`, `cachePrefix`, `sitemapPageLimit`, `defaultSeconds`, and `imagesSeconds`).

```text
config/
├── main.yml         # Core site settings (optional; defaults to {})
├── virtual.yml      # External URL items injected into collections (optional; defaults to [])
└── mappings/        # Collection & passthrough definitions (*.yml / *.yaml)

data/
├── navigation.yml   # Exposed by filename (e.g. `navigation`)
└── courses.yml      # Exposed recursively (e.g. `courses`, or `sub/file.yml` -> `sub.file`)
```

---

## `config/main.yml`

Controls global site settings, styles, 404 handling, `robots.txt`, and front-end caching.

```yaml
siteUrl: "https://example.com/"
basePath: "/"
dateTimezone: Europe/Paris  # Used for date-based collection view comparisons; defaults to UTC
theme: themes/modern  # Optional relative path (defaults to "theme"; override with THEME_DIR env var)

pageNotFound:
  layout: bare        # Renders with layouts/bare
  path: /404.md       # Relative to content/

styles:
  type: scss          # Looks for theme/styles/style.<type>
  pipelines:          # Optional external CSS pipelines (Tailwind, UnoCSS, PostCSS, ...)
    - name: tailwind
      input: theme/assets/css/tailwind-input.css
      output: tailwind.css
      build: npx @tailwindcss/cli -i {input} -o {output} --minify
      watch: npx @tailwindcss/cli -i {input} -o {output} --watch

robots:
  userAgent: "*"
  allow:
    - "/"
  disallow: []
  sitemap: "https://example.com/sitemap.xml"

frontCaching:
  cachePrefix: my-site-
  collections:
    - pages
  sitemapPageLimit: 100
  expiry:
    defaultSeconds: 3600
    imagesSeconds: 432000
```

- **`pageNotFound`**: reads `content/<path>` (ignoring the original so no duplicate is built) and emits `404.html`. If the file doesn't exist, a fallback Markdown message is used.
- **`robots`**:
  - String path → copies that file to `/robots.txt`
  - Object → generates `/robots.txt` from the rules
  - Boolean `true` → auto-generates defaults from `site`, `noindex` pages, and `sitemap.xml`
- **`frontCaching`**: enables service worker registration (`/assets/front/register-service-worker.js`) and emits `/sw.js` using `theme/cache.yaml`'s `precache` list.

---

## `config/mappings/*.yml`

Each YAML file in `config/mappings/` defines either a **rendering mapping** (with or without a collection) or a **passthrough copy mapping**.

### Rendering mapping

Page-only mappings render pages from a source directory without registering a collection:

```yaml
source: pages
layout: page
permalink: /:slug
```

Use `collection` when the source should be available as a collection or needs collection features such as listings, sorting, or `groupBy`.

```yaml
collection: articles
source: articles         # Relative to content/
permalink: /r/:slug
layout: article          # Resolves to layouts/article.pug
sortBy: date
sortOrder: desc          # "asc" (default) or "desc"
indexAsRoot: false

listing:
  path: ressources
  layout: article-list
  pagination:
    size: 12

groupBy:
  tags:
    path: t
    layout: tag-list
    # sortBy defaults to the mapping's sortBy, or "date" if omitted
    # sortOrder defaults to the mapping's sortOrder, or "desc" when defaulting to "date"
    metadata:
      technique:
        title: Technical resources
        description: Guides and notes.
        hue: 120           # Optional number from 0 to 360
  folders:
    path: f
    layout: folder-list
    sortBy: order          # Optional per-group sort field (supports numbers, dates, strings)
    sortOrder: asc         # "asc" or "desc"
    metadata:
      intro:
        title: Introduction
```

### Grouping (`groupBy`)

Use `groupBy` to group a collection by **any** front matter field (single string or list of strings, e.g. `tags`, `folders`, `authors`, `categories`). Each entry `<key>` creates:

- A derived collection `<collection><Key>` (e.g. `articlesTags`, `articlesFolders`, `articlesAuthors`) containing `{ name, slug, key, url, metadata, items }`.
- Virtual archive pages at `/<path>/<slug>/` rendered with `layouts/<layout>.pug` and exposed as `groupPage`.
- Per-item membership and prev/next navigation data exposed as `groupData.<key>` (array of `{ name, slug, key, url, count, items, currentIndex, previous, next, metadata }`).
- Automatic inclusion in `sitemap.xml`.

Sorting rules for items inside each group:
- `sortBy`: `groupBy.<key>.sortBy` → mapping `sortBy` → `"date"`.
- `sortOrder`: `groupBy.<key>.sortOrder` → `"asc"` (when overriding `sortBy`) → mapping `sortOrder` → `"desc"` when defaulting to `"date"` (else `"asc"`).

Use `groupBy` for grouped listings. Legacy `tagListing` and `folderListing` mapping keys are still accepted and mapped to `groupBy.tags` and `groupBy.folders`.

```yaml

### Collection views

Use `collectionViews` to define named, filtered subsets of a collection. Views can overlap, support field operators, and optionally generate their own listings. The `today` value uses `dateTimezone` from `config/main.yml` (UTC by default).

See [Collection Views](../collection-views/) for the full guide, operators, examples, and compatibility details.

`dateSplit` creates the `<collection>Ante` and `<collection>Post` views:

```yaml
dateSplit:
  key: startDate
  anteListing:
    path: events/past
    layout: event-list
    pagination:
      size: 12
  postListing:
    path: events/upcoming
    layout: event-list
    pagination:
      size: 12
```

### Passthrough copy mapping

```yaml
source: images
passthroughCopy: true
output: true
destination: assets/images
```

Passthrough mappings cannot be combined with rendering fields (`permalink`, `layout`, `collection`, `listing`, `dateSplit`, `collectionViews`, `groupBy`, `sortBy`, `sortOrder`, `indexAsRoot`).

---

## `config/virtual.yml`

Lists external resources that should appear inside a configured collection without generating a local HTML page (`permalink: false`):

```yaml
- title: External guide
  collection: articles
  date: 2026-06-01
  externalUrl: https://example.org/guide
  tags:
    - technique
```

Each entry must reference a valid `collection` from `config/mappings/` and provide an absolute HTTP(S) `externalUrl`. The content field `external-url` is also accepted and normalized to `externalUrl`; other fields are preserved as written.

---

## Draft filtering

Any content file with `draft: true` in its frontmatter is automatically excluded by Benchpress's draft preprocessor.
