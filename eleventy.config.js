import pugPlugin from "@11ty/eleventy-plugin-pug";
import yaml from "js-yaml";
import { readFile } from "node:fs/promises";
import computeData, { isHttpUrl } from './src/_gen/computeData.js';
import { loadMapping } from './src/_gen/loadMapping.js';
import createPermalinkData from './src/_gen/permalink.js';
import { buildTagPages } from './src/_gen/tagging.js';
import { buildFolderPages } from './src/_gen/foldering.js';
import createTagListingsTemplate from './src/tag-listings.11ty.js';
import createFolderListingsTemplate from './src/folder-listings.11ty.js';
import CacheCollections from './src/cache-collections.11ty.js';
import customMarkdownEngine from './src/_gen/customMarkdownEngine.js';
import Sitemap from './src/sitemap.11ty.js';

export default async function(eleventyConfig) {
  eleventyConfig.addPlugin(pugPlugin);

  eleventyConfig.addPassthroughCopy({ "theme/assets": "assets/theme" });
  eleventyConfig.addPassthroughCopy({
    "src/front/register-service-worker.js": "assets/front/register-service-worker.js",
  });

  eleventyConfig.addDataExtension("yml", yaml.load);
  eleventyConfig.addGlobalData("site", {
    url: new URL(process.env.SITE_URL || "https://alpha.mallouestan.io").origin,
  });

  // Add dynamic mapping and layout data
  const mapping = await loadMapping();
  const passthroughMappings = mapping.filter((entry) => entry["passthrough-copy"] === true);
  const renderingMappings = mapping.filter((entry) => entry["passthrough-copy"] !== true);
  const virtualResources = yaml.load(
    await readFile("config/virtual.yml", "utf8")
  );
  if (!Array.isArray(virtualResources)) {
    throw new Error("config/virtual.yml must contain a list of virtual resources.");
  }
  for (const [index, resource] of virtualResources.entries()) {
    const label = `virtual resource ${index + 1}`;
    if (!resource || typeof resource !== "object" || Array.isArray(resource)) {
      throw new Error(`${label} must be an object.`);
    }
    if (
      typeof resource.collection !== "string" ||
      !renderingMappings.some((entry) => entry.collection === resource.collection)
    ) {
      throw new Error(`${label} must specify a collection defined in config/mappings/.`);
    }
    if (!isHttpUrl(resource["external-url"])) {
      throw new Error(`${label} must specify an absolute HTTP(S) external-url.`);
    }

    const resourceMapping = renderingMappings.find(
      (entry) => entry.collection === resource.collection
    );
    eleventyConfig.addTemplate(
      `${resourceMapping.source}/virtual-external-resource-${index}.md`,
      "",
      resource
    );
  }
  const sitemapListings = renderingMappings
    .filter((entry) =>
      entry.collection &&
      entry.listing?.pagination?.size > 0
    )
    .map((entry) => ({
      collection: entry.collection,
      path: entry.listing.path.replace(/^\/+|\/+$/g, ""),
      pageSize: entry.listing.pagination.size,
    }));
  const sitemapTagListings = renderingMappings
    .filter((entry) => entry.collection && entry["tag-listing"])
    .map((entry) => ({
      collection: `${entry.collection}Tags`,
      path: entry["tag-listing"].path.replace(/^\/+|\/+$/g, ""),
    }));
  const sitemapFolderListings = renderingMappings
    .filter((entry) => entry.collection && entry["folder-listing"])
    .map((entry) => ({
      collection: `${entry.collection}Folders`,
      path: entry["folder-listing"].path.replace(/^\/+|\/+$/g, ""),
    }));
  eleventyConfig.addGlobalData("sitemapListings", sitemapListings);
  eleventyConfig.addGlobalData("sitemapTagListings", sitemapTagListings);
  eleventyConfig.addGlobalData("sitemapFolderListings", sitemapFolderListings);
  eleventyConfig.addTemplate("sitemap.11ty.js", Sitemap);

  const cacheConfig = yaml.load(await readFile("theme/cache.yaml", "utf8"));
  const precacheUrls = cacheConfig?.precache;
  const cacheCollections = cacheConfig?.collections ?? [];
  const sitemapPageLimit = cacheConfig?.["sitemap-page-limit"];
  const expiry = cacheConfig?.expiry;
  const cachePrefix = cacheConfig?.["cache-prefix"] ?? "static-site-";
  if (
    typeof cachePrefix !== "string" ||
    cachePrefix.trim().length === 0 ||
    !Array.isArray(precacheUrls) ||
    precacheUrls.some((url) =>
      typeof url !== "string" || !url.startsWith("/") || url.startsWith("//")
    ) ||
    !Array.isArray(cacheCollections) ||
    cacheCollections.some((collection) =>
      typeof collection !== "string" ||
      !renderingMappings.some((entry) => entry.collection === collection)
    ) ||
    !Number.isSafeInteger(sitemapPageLimit) ||
    sitemapPageLimit < 0 ||
    !Number.isSafeInteger(expiry?.["default-seconds"]) ||
    expiry["default-seconds"] <= 0 ||
    !Number.isSafeInteger(expiry?.["images-seconds"]) ||
    expiry["images-seconds"] <= 0
  ) {
    throw new Error("theme/cache.yaml must define root-relative precache URLs, valid collection names, a non-negative sitemap-page-limit, and positive expiry durations in seconds.");
  }

  eleventyConfig.addGlobalData("cacheCollections", [...new Set(cacheCollections)]);
  eleventyConfig.addTemplate("cache-collections.11ty.js", CacheCollections);

  const workerSource = await readFile("src/front/sw.js", "utf8");
  const configPlaceholder = "const CACHE_CONFIG = __CACHE_CONFIG__;";
  if (!workerSource.includes(configPlaceholder)) {
    throw new Error("Service worker is missing its cache configuration placeholder.");
  }
  const workerConfig = {
    cachePrefix,
    precacheUrls,
    collections: [...new Set(cacheCollections)],
    sitemapPageLimit,
    defaultMaxAge: expiry["default-seconds"] * 1000,
    imageMaxAge: expiry["images-seconds"] * 1000,
  };
  const configuredWorkerSource = workerSource.replace(
    configPlaceholder,
    `const CACHE_CONFIG = ${JSON.stringify(workerConfig)};`
  );
  eleventyConfig.addTemplate("sw.11ty.js", configuredWorkerSource, {
    permalink: "/sw.js",
    eleventyExcludeFromCollections: true,
  });

  for (const entry of passthroughMappings) {
    if (entry.output) {
      const source = `content/${entry.source.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "")}`;
      const destination = entry.destination
        .replace(/\\/g, "/")
        .replace(/^\/+|\/+$/g, "");
      eleventyConfig.addPassthroughCopy({ [source]: destination });
    }
  }

  const permalinkData = createPermalinkData(renderingMappings);
  eleventyConfig.addGlobalData("permalink", () => permalinkData);

  for (const map of renderingMappings) {
    if (map["tag-listing"]) {
      const tagListing = map["tag-listing"];
      const tagCollection = `${map.collection}Tags`;
      eleventyConfig.addCollection(tagCollection, (collectionApi) => {
        const articles = collectionApi.getAll().filter((item) => {
          const inputPath = item.inputPath.replace(/\\/g, "/");
          return inputPath.startsWith(`./content/${map.source}/`);
        });

        return buildTagPages(articles, map.collection, tagListing.path, tagListing.tags);
      });

      eleventyConfig.addTemplate(
        `${tagListing.path.replace(/^\/+|\/+$/g, "")}/index.11ty.js`,
        createTagListingsTemplate({
          layout: tagListing.layout,
          collection: tagCollection,
        })
      );
    }

    if (map["folder-listing"]) {
      const folderListing = map["folder-listing"];
      const folderCollection = `${map.collection}Folders`;
      eleventyConfig.addCollection(folderCollection, (collectionApi) => {
        const resources = collectionApi.getAll().filter((item) => {
          const inputPath = item.inputPath.replace(/\\/g, "/");
          return inputPath.startsWith(`./content/${map.source}/`);
        });

        return buildFolderPages(resources, folderListing.path);
      });

      eleventyConfig.addTemplate(
        `${folderListing.path.replace(/^\/+|\/+$/g, "")}/index.11ty.js`,
        createFolderListingsTemplate({
          layout: folderListing.layout,
          collection: folderCollection,
        })
      );
    }

    if (map.listing) {
      if (!map.collection) {
        throw new Error(`Mapping for "${map.source}" has a listing but no collection.`);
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
        const items = collectionApi.getAll().filter((item) => {
          const inputPath = item.inputPath.replace(/\\/g, "/");
          return inputPath.startsWith(`./content/${map.source}/`);
        });

        if (map.sortBy) {
          items.sort((a, b) =>
            String(a.data[map.sortBy] ?? "").localeCompare(String(b.data[map.sortBy] ?? ""))
          );
        }

        return items;
      });
    }
  }

  eleventyConfig.addGlobalData("eleventyComputed", () => computeData(renderingMappings));

  // Configure Markdown renderer
  customMarkdownEngine(eleventyConfig);

  return {
    passthroughFileCopy: true,
    markdownTemplateEngine: "liquid",
    templateFormats: ["html", "pug", "md", "11ty.js"],
    dir: {
      input: "content",
      output: "_site",
      includes: "../theme/_includes",
      data: "../config/_data",
    },
  };
};
