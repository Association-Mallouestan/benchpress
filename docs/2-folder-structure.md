---
title: "Understanding the folder structure"
folders:
  - getting-started
---

After [getting started with Docker](../getting-started-docker/), take a moment to see how the Benchpress Plate organizes a site. Keeping content separate from configuration and presentation makes the site easier to understand and change.

## The site root

| Path | What belongs here |
| --- | --- |
| `content/` | Markdown pages and collection items such as articles and events. |
| `config/` | Site settings and mappings that connect content to collections, layouts, and output paths. |
| `data/` | Shared YAML data exposed to templates, such as navigation and footer content. |
| `components/` | Reusable interface components used by Markdown and layouts. |
| `themes/` | Layouts, styles, scripts, and static assets that control presentation. |
| `build.sh` / `dev.sh` | Scripts to build the static site or run the development server. |
| `_site/` | Generated output. Edit the source directories, not files here. |

For example, an article lives in `content/articles/`, while its collection mapping is configured in `config/mappings/articles.yml`. A page-specific content change usually belongs in `content/`; a change to how a collection is listed or routed belongs in `config/`.

## Group related guides with folders

Benchpress can group collection items into folder listings. Add one or more folder names to an item's front matter:

```yaml
---
title: Getting started with Docker
folders:
  - getting-started
---
```

Then configure the collection mapping with `groupBy` and optional display metadata:

```yaml
groupBy:
  folders:
    path: r/folders
    layout: folder-list
    sortBy: order       # Optional; defaults to the mapping's sortBy, or "date"
    sortOrder: asc
    metadata:
      getting-started:
        title: Getting started
        description: Set up a site and learn its structure.
```

The folder identifier in the content (`getting-started`) matches the key under `groupBy.folders.metadata`. The `path` sets the route prefix, so this example creates a browsable section at `/r/folders/getting-started/`. Items can belong to more than one folder by listing multiple names in their front matter. The same `groupBy` mechanism also powers `tags` and any other front matter field (e.g. `authors`, `categories`).

The Benchpress documentation uses this pattern to group its Docker and folder-structure guides under **Getting started**, and its configuration, collection-view, component, and asset guides under **Site building**. Those sections appear in the docs navigation and on the guides listing page.

## How to explore the Plate

1. Start with `content/` to find the Markdown or media you want to change.
2. Check `config/mappings/` when you need to change a collection, URL, listing, or folder.
3. Check `data/` for site-wide values used by multiple pages.
4. Look in `themes/` for presentation changes, or `components/` for reusable interface pieces.
5. Run `./dev.sh` to preview changes. The generated site is written to `_site/`.

The exact files vary by site, but this separation is the same foundation used by the Benchpress Plate.
