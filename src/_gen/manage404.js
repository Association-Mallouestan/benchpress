import { readFile } from "node:fs/promises";
import path from "node:path";

export default async function manage404(eleventyConfig, main = {}) {
  const config404 = main.pageNotFound ?? {};
  const relativePath = (config404.path || "404.md")
    .replace(/\\/g, "/")
    .replace(/^\.?\//, "");

  const fsPath = path.join("content", relativePath);
  const ignorePath = path.posix.join("content", relativePath);
  const layout = config404.layout ? `layouts/${config404.layout}` : undefined;

  let fileContents = "# Page not found\n\nThe requested page could not be found.";

  try {
    // 1. Read the Markdown file contents from disk as a UTF-8 string
    fileContents = await readFile(fsPath, "utf8");

    // 2. Ignore the physical file so Eleventy doesn't render a second unstyled copy
    eleventyConfig.ignores.add(ignorePath);
  } catch {
    // File does not exist on disk — keeps the fallback Markdown string above
  }

  // 3. Pass fileContents to addTemplate under a virtual filename
  eleventyConfig.addTemplate("__404.md", fileContents, {
    title: "Page Not Found",
    ...(layout ? { layout } : {}),
    permalink: "404.html",
    eleventyExcludeFromCollections: true,
  });
}