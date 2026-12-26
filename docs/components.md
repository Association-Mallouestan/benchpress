# Components

Benchpress provides a single unified component renderer ([renderComponent.js](../src/_gen/renderComponent.js)) used by both Markdown fenced blocks and Pug layouts.

## Directory layout & lookup order

Components live under `theme/_includes/components/`. Given a component name `<name>` (letters, numbers, underscores, or hyphens), Benchpress resolves the template in this order:

1. `theme/_includes/components/<name>/<name>.pug`
2. If `theme/_includes/components/<name>/` contains **exactly one** `.pug` file, that file is used (multiple `.pug` files without `<name>.pug` throws an error)
3. `theme/_includes/components/<name>.pug`

Optional styles and scripts can live right next to the component `.pug` file:

```text
theme/_includes/components/
└── contact-form/
    ├── contact-form.pug       # Markup
    ├── contact-form.scss      # Auto-imported into style.css
    └── contact-form.chunk.js  # Emitted as _site/assets/theme/js/contact-form.js
```

See [Front-end Assets](assets.md) for script and style bundling rules.

## Using components in Markdown

Write a fenced code block with the `component` language tag containing a YAML mapping with a `name` field:

````markdown
```component
name: upcoming-events
eyebrow: Calendar
title: Upcoming gatherings
count: 3
by-tag:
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

## Context contract inside a component

Both Markdown and Pug call sites receive the same variables:

| Variable | Description |
| --- | --- |
| `site`, `data`, `collections`, `navigation`, `page`, `helpers`, `main`, `md`, `eleventyConfig` | Shared globals (available in both Markdown and Pug) |
| `...props` | Explicit props passed to the component (spread at top level; always win over globals) |
| `props` | Raw props object (useful for kebab-case keys like `props["by-tag"]`) |
| `ctx` | Full page/layout context (`env` in Markdown, or `locals` passed to `helpers.component`). Kept namespaced so page frontmatter like `ctx.title` never leaks into a component's own `title` prop. |

Pug template caching is enabled when `NODE_ENV=production` and disabled in development so component edits reload immediately.

## Writing reusable components

To keep components easy to copy between Benchpress projects:

- Reference CSS custom properties (e.g. `var(--surface)`, `var(--ink)`, `var(--line)`, `var(--accent)`) instead of hardcoded colors/fonts so each theme can override tokens without editing the component.
- Guard optional props with defaults when a Markdown author might omit them.
- Keep component-specific scripts colocated as `<name>.chunk.js` when they are heavy or only needed on certain pages.
