---
title: "Front-end Assets"
folders:
  - getting-started
---

Benchpress compiles and minifies JS and CSS directly into `_site/assets/theme/`, leaving `theme/` untouched and read-only friendly.

All non-JS folders inside `theme/assets/` (such as `images/`, `fonts/`, etc.) are passthrough-copied to `_site/assets/theme/<folder>/`. `theme/assets/js/` is excluded from passthrough copy so only bundled scripts are shipped.

Build order (`npm run build`):

```text
eleventy  ──▶  npm run styles  ──▶  npm run scripts
```

---

## JavaScript bundling (`compileScripts.js`)

Powered by `esbuild`. Recursively scans `theme/assets/js/`, `components/`, and `theme/_includes/components/` (with theme overrides replacing matching shared components) for `.js` and `.mjs` files (sorted alphabetically) and writes minified IIFE bundles (`target: es2020`) to `_site/assets/theme/js/`.

### Filename-based rules

| Filename pattern | Output | Example |
| --- | --- | --- |
| `<name>.js` / `<name>.mjs` | Bundled into **`main.js`** | `navigation.js`, `tabs.mjs` → `main.js` |
| `<name>.<bundle>.js` / `.mjs` | Bundled into **`<bundle>.js`** | `a.forms.js` + `b.forms.mjs` → `forms.js` |
| `<name>.chunk.js` / `.mjs` | Standalone minified **`<name>.js`** | `ont-graph.chunk.js` → `ont-graph.js` |

Notes:
- Each file is imported into its bundle in module scope, so top-level `const`/`let`/`function` declarations never collide across files.
- Collisions (e.g. `foo.chunk.js` alongside `bar.foo.js`) throw a build error.
- Invalid names (e.g. `.chunk.js`, `foo..js`) throw a build error.
- `--watch` mode emits linked sourcemaps for easier debugging.

---

## Styles (`compileStyles.js`)

Benchpress is intentionally CSS-framework-agnostic. It ships only `sass` and `esbuild` and lets each site opt into external tools (Tailwind v4, UnoCSS, PostCSS, LightningCSS, etc.) via `config/main.yml`.

### Built-in SCSS / Sass

1. Reads `theme/styles/style.<type>` (`type` defaults to `scss`). If the file does not exist, the Sass step is skipped cleanly.
2. Auto-discovers all `*.scss` / `*.sass` files under `components/` and `theme/_includes/components/` (with theme overrides replacing matching shared components, sorted alphabetically) and imports them after `style.<type>` via a virtual `@use` entry — so `style.scss` may freely contain regular CSS rules as well as `@use` rules.
3. Minifies the compiled CSS with `esbuild` and writes it to `_site/assets/theme/css/style.css`.

### Optional external pipelines (`styles.pipelines`)

Configure any CLI-based CSS tool under `styles.pipelines` in `config/main.yml`:

```yaml
styles:
  type: scss
  pipelines:
    - name: tailwind
      input: theme/assets/css/tailwind-input.css
      output: tailwind.css
      build: npx @tailwindcss/cli -i {input} -o {output} --minify
      watch: npx @tailwindcss/cli -i {input} -o {output} --watch
```

UnoCSS example:

```yaml
styles:
  type: scss
  pipelines:
    - name: unocss
      input: theme/styles/uno.css
      output: uno.css
      build: npx unocss "theme/**/*.{pug,md,html,js}" -o {output} --minify
      watch: npx unocss "theme/**/*.{pug,md,html,js}" -o {output} --watch
```

Rules:
- `name` and `build` are required non-empty strings.
- `output` must be a **relative path** inside `_site/assets/theme/css/` (absolute paths and `..` are rejected).
- `{input}` (when `input` is set) resolves relative to the site root; `{output}` resolves to `_site/assets/theme/css/<output>`.
- In `--watch` mode, pipelines with a `watch` command run as managed child processes and are stopped cleanly on `SIGINT`/`SIGTERM`. Pipelines without `watch` run `build` once on startup.
