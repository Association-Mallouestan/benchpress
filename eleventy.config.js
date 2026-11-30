import pugPlugin from "@11ty/eleventy-plugin-pug";
import { readFile } from 'node:fs/promises';
import yaml from 'js-yaml';

async function loadYaml(filePath) {
  try {
    const fileContents = await readFile(filePath, 'utf8');
    const data = yaml.load(fileContents);
    return data;
  } catch (error) {
    console.error('Failed to read or parse YAML:', error);
    throw error;
  }
}

export default async function(eleventyConfig) {
  eleventyConfig.addPlugin(pugPlugin);
  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });

  // Add dynamic mapping and layout data
  const mapping = await loadYaml('./config/mapping.yml');
  console.log('Loaded mapping:', mapping);

  eleventyConfig.addGlobalData("eleventyComputed", () => {
  return {
    permalink: (data) => {
      const inputPath = data.page.inputPath.replace(/\\/g, "/");
      console.log("Checking:", inputPath); // Verify this runs!

      for (const map of mapping) {
        if (inputPath.startsWith(`./content/${map.path}/`)) {
          return map.permalink.replace("/:slug", `/${data.page.fileSlug}`);
        }
      }

      return data.permalink;
    },
    layout: (data) => {
    
    // Keep any layout explicitly set in a Markdown file.
    if (data.layout) return data.layout;

    const inputPath = data.page.inputPath.replace(/\\/g, "/");

    for (const map of mapping) {
      if (inputPath.startsWith(`./content/${map.path}/`)) {
        return `layouts/${map.layout}.pug`;
      }
    }
  }
  };
});

  return {
    passthroughFileCopy: true,
    markdownTemplateEngine: "pug",
    templateFormats: ["html", "pug", "md"],
    dir: {
      input: "content",
      output: "_site",
      includes: "../src/_includes",
      data: "../src/_data",
    },
  };
};
