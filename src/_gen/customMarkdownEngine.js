import path from "node:path";
import yaml from "js-yaml";
import footnote from "markdown-it-footnote";
import { renderComponent } from "./renderComponent.js";

export default async function (eleventyConfig, main, themeDir = "theme") {
  const themeIncludesDir = path.resolve(process.cwd(), themeDir, "_includes");
  eleventyConfig.amendLibrary("md", (md) => {
    md.use(footnote);

    const defaultFenceRenderer = md.renderer.rules.fence;

    md.renderer.rules.fence = (tokens, idx, options, env, self) => {
      const token = tokens[idx];
      if (token.info.trim() !== "component") {
        return defaultFenceRenderer(tokens, idx, options, env, self);
      }

      const source = env?.page?.inputPath ?? null;
      const location = source ? ` (in ${source})` : "";

      let data;
      try {
        data = yaml.load(token.content);
      } catch (error) {
        throw new Error(
          `[component] Invalid YAML in component code block${location}: ${error.message}`,
          { cause: error }
        );
      }

      if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw new Error(
          `[component] A component code block must contain a YAML mapping with a name field${location}.`
        );
      }

      const { name: componentName, ...props } = data;
      if (typeof componentName !== "string" || !/^[\w-]+$/.test(componentName)) {
        throw new Error(
          `[component] A component code block must specify a valid name, such as \`name: card\`${location}.`
        );
      }

      return renderComponent(componentName, props, {
        ctx: env,
        globals: {
          ...eleventyConfig.globalData,
          main,
          md,
          eleventyConfig,
        },
        source,
        themeIncludesDir,
      });
    };
  });
}
