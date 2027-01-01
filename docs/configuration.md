# Configuration & Data

Benchpress preloads site configuration from `config/` (watched automatically during `npm run dev`), while template data in `data/` is loaded recursively through Eleventy's native data cascade (`dir.data: "../data/"`).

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
site-url: "https://example.com/"
base-path: "/"
date-timezone: Europe/Paris  # Used for date-based collection view comparisons; defaults to UTC
theme: themes/modern  # Optional relative path (defaults to "theme"; override with THEME_DIR env var)

404-page:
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

front-caching:
  cache-prefix: my-site-
  collections:
    - pages
  sitemap-page-limit: 100
  expiry:
    default-seconds: 3600
    images-seconds: 432000
```

- **`404-page`**: reads `content/<path>` (ignoring the original so no duplicate is built) and emits `404.html`. If the file doesn't exist, a fallback Markdown message is used.
- **`robots`**:
  - String path → copies that file to `/robots.txt`
  - Object → generates `/robots.txt` from the rules
  - Boolean `true` → auto-generates defaults from `site`, `noindex` pages, and `sitemap.xml`
- **`front-caching`**: enables service worker registration (`/assets/front/register-service-worker.js`) and emits `/sw.js` using `theme/cache.yaml`'s `precache` list.

---

## `config/mappings/*.yml`

Each YAML file in `config/mappings/` defines either a **rendering mapping** (collection) or a **passthrough copy mapping**.

### Rendering mapping

```yaml
collection: articles
source: articles         # Relative to content/
permalink: /r/:slug
layout: article          # Resolves to layouts/article.pug
sortBy: date
sortOrder: desc          # "asc" (default) or "desc"
index-as-root: false

listing:
  path: ressources
  layout: article-list
  pagination:
    size: 12

tag-listing:
  path: t
  layout: tag-list
  tags:
    technique:
      title: Technical resources
      description: Guides and notes.
      hue: 120           # Optional number from 0 to 360

folder-listing:
  path: f
  layout: folder-list
  folders:
    intro:
      title: Introduction
```

### Collection views

Define named, filtered views over a collection with `collection-views`. Views are independent and may overlap. Each view is available as `<collection><ViewName>` (for example, `eventsUpcoming`) to templates and can optionally have its own paginated listing:

```yaml
collection: events
source: events
permalink: /events/:slug
layout: event

collection-views:
  upcoming:
    where:
      field: startDate
      operator: gte
      value: today
    sortBy: startDate
    sortOrder: asc
    listing:
      path: events/upcoming
      layout: event-list
      pagination:
        size: 12
  past:
    where:
      field: startDate
      operator: lt
      value: today
    sortBy: startDate
    sortOrder: desc
    listing:
      path: events/past
      layout: event-list
      pagination:
        size: 12
  featured:
    where:
      field: featured
      operator: eq
      value: true
```

`where` supports `eq`, `ne`, `in`, `not-in`, `contains`, `exists`, `not-exists`, `lt`, `lte`, `gt`, and `gte`. Membership operators work with scalar values or arrays such as `tags`; range operators compare numbers or dates. The special value `today` means the current calendar date in `date-timezone` from `config/main.yml` (UTC by default), so date-only events stay upcoming for their whole date.

When a view defines `listing`, Benchpress creates the listing template and includes its paginated URLs in `sitemap.xml`. A view without `listing` is still available to templates without generating a page.

### Legacy date-split

Existing mappings can continue using `date-split`; it is shorthand for `ante` (`<collection>Ante`, before today, newest first) and `post` (`<collection>Post`, today or later, soonest first) collection views:

```yaml
date-split:
  key: startDate
  ante-listing:
    path: events/past
    layout: event-list
    pagination:
      size: 12
  post-listing:
    path: events/upcoming
    layout: event-list
    pagination:
      size: 12
```

New mappings should use `collection-views` for clearer names and additional filters.

### Passthrough copy mapping

```yaml
source: images
passthrough-copy: true
output: true
destination: assets/images
```

Passthrough mappings cannot be combined with rendering fields (`permalink`, `layout`, `collection`, `listing`, `date-split`, `collection-views`, `tag-listing`, `folder-listing`, `sortBy`, `sortOrder`, `index-as-root`).

---

## `config/virtual.yml`

Lists external resources that should appear inside a configured collection without generating a local HTML page (`permalink: false`):

```yaml
- title: External guide
  collection: articles
  date: 2026-06-01
  external-url: https://example.org/guide
  tags:
    - technique
```

Each entry must reference a valid `collection` from `config/mappings/` and provide an absolute HTTP(S) `external-url`.

---

## Draft filtering

Any content file with `draft: true` in its frontmatter is automatically excluded by Benchpress's draft preprocessor.
