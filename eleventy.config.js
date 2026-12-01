import pugPlugin from "@11ty/eleventy-plugin-pug";
import yaml from "js-yaml";
import computeData from './src/_gen/computeData.js';
import { loadMapping } from './src/_gen/loadMapping.js';
import createPermalinkData from './src/_gen/permalink.js';

export default async function(eleventyConfig) {
  eleventyConfig.addPlugin(pugPlugin);
  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
  eleventyConfig.addDataExtension("yml", yaml.load);

  // Add dynamic mapping and layout data
  const mapping = await loadMapping();
  const permalinkData = createPermalinkData(mapping);
  eleventyConfig.addGlobalData("permalink", () => permalinkData);

  for (const map of mapping) {
    if (map.listing) {
      if (!map.collection) {
        throw new Error(`Mapping for "${map.path}" has a listing but no collection.`);
      }

      eleventyConfig.addTemplate(`${map.listing.path}/index.md`, "", {
        layout: `layouts/${map.listing.layout}.pug`,
        pagination: {
          ...map.listing.pagination,
          data: `collections.${map.collection}`,
          alias: map.collection,
        },
      });
    }

    if (map.collection) {
      eleventyConfig.addCollection(map.collection, (collectionApi) => {
        return collectionApi.getAll().filter((item) => {
          const inputPath = item.inputPath.replace(/\\/g, "/");
          return inputPath.startsWith(`./content/${map.path}/`);
        });
      });
    }
  }

  eleventyConfig.addGlobalData("eleventyComputed", () => computeData(mapping));

  return {
    passthroughFileCopy: true,
    markdownTemplateEngine: "pug",
    templateFormats: ["html", "pug", "md"],
    dir: {
      input: "content",
      output: "_site",
      includes: "../src/_includes",
      data: "../config/_data",
    },
  };
};
