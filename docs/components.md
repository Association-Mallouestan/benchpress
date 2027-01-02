---
title: "Components"
folders:
  - site-building
---

Benchpress provides a single unified component renderer ([renderComponent.js](https://github.com/Association-Mallouestan/benchpress/blob/main/src/_gen/renderComponent.js)) used by both Markdown fenced blocks and Pug layouts.

## Directory layout & lookup order

Reusable components live under `components/`, with optional per-site overrides in `theme/_includes/components/`. Given a component name `<name>` (letters, numbers, underscores, or hyphens), Benchpress checks `theme/_includes/components/` first and falls back to `components/`.

Within each directory, Benchpress resolves the template in this order:

1. `<dir>/<name>/<name>.pug`
2. If `<dir>/<name>/` contains **exactly one** `.pug` file, that file is used (multiple `.pug` files without `<name>.pug` throws an error)
3. `<dir>/<name>.pug`

Optional styles and scripts can live right next to the component `.pug` file. When a top-level component folder or matching asset file exists in `theme/_includes/components/`, the corresponding entry in `components/` is skipped so overrides replace the shared component cleanly:

```text
components/
└── contact-form/
    ├── contact-form.pug       # Markup
    ├── contact-form.scss      # Auto-imported into style.css
    └── contact-form.chunk.js  # Emitted as _site/assets/theme/js/contact-form.js
```

See [Front-end Assets](../assets/) for script and style bundling rules.

## Using components in Markdown

Write a fenced code block with the `component` language tag containing a YAML mapping with a `name` field:

````markdown
```component
name: upcoming-events
eyebrow: Calendar
title: Upcoming gatherings
count: 3
byTag:
  - workshop
```
````

If the YAML is invalid, the component is missing, or rendering fails, Benchpress throws an error that includes the source file path (`env.page.inputPath`).

## Using components in Pug layouts

Call `helpers.component(name, props, ctx)`:

```pug
//- Without page context
!= helpers.component('save-the-date', { startDate, endDate })

//- With full layout context (accessible as `ctx` inside the component)
!= helpers.component('my-component', { heading: 'Hello' }, locals)
```

## Loading default props with `fromData`

Any component (from Markdown or Pug) can optionally pull default props from global data loaded from `data/` using `fromData`:

````markdown
```component
name: grid-list
fromData: courses          # Supports dot-paths (e.g. catalog.courses)
title: Nos stages           # Explicit props always override data values
```
````

In Pug:

```pug
!= helpers.component('grid-list', { fromData: 'courses', title: 'Nos stages' }, locals)
```

Resolution rules:
- If the target value is a **plain object**, its properties are shallow-merged into `props`.
- If the target value is an **array**, it is bound to `items` (i.e. `{ items: value }`).
- Explicit props always override values loaded via `fromData`.
- Paths that do not exist, use forbidden prototype keys (`__proto__`, `constructor`, `prototype`), or resolve to a non-object/non-array throw an error with the source file path.

## Context contract inside a component

Both Markdown and Pug call sites receive the same variables:

| Variable | Description |
| --- | --- |
| `site`, `data`, `collections`, `navigation`, `page`, `helpers`, `main`, `md`, `eleventyConfig` | Shared globals (available in both Markdown and Pug) |
| `...props` | Merged props from `fromData` (if any) and explicit props (spread at top level; explicit props always win) |
| `props` | Raw merged props object (for example, `props.byTag`) |
| `ctx` | Full page/layout context (`env` in Markdown, or `locals` passed to `helpers.component`). Kept namespaced so page frontmatter like `ctx.title` never leaks into a component's own `title` prop. |

Pug template caching is enabled when `NODE_ENV=production` and disabled in development so component edits reload immediately.

## Writing reusable components

To keep components easy to copy between Benchpress projects:

- Reference CSS custom properties (e.g. `var(--surface)`, `var(--ink)`, `var(--line)`, `var(--accent)`) instead of hardcoded colors/fonts so each theme can override tokens without editing the component.
- Guard optional props with defaults when a Markdown author might omit them.
- Keep component-specific scripts colocated as `<name>.chunk.js` when they are heavy or only needed on certain pages.
