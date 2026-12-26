import { renderComponent } from "./renderComponent.js";

export function withBase(targetPath = "", base = "") {
  if (/^https?:\/\//i.test(targetPath)) return targetPath;
  const cleanBase = base.replace(/\/+$/, "");
  const normalizedPath = targetPath.startsWith("/") ? targetPath : `/${targetPath}`;
  return `${cleanBase}${normalizedPath}`;
}

export function createHelpers({ main = null, eleventyConfig = null } = {}) {
  return {
    withBase,
    component(name, props = {}, ctx = null) {
      return renderComponent(name, props, {
        ctx,
        globals: {
          ...(eleventyConfig?.globalData ?? {}),
          main,
          eleventyConfig,
        },
        source: ctx?.page?.inputPath ?? null,
      });
    },
  };
}

export default createHelpers();
