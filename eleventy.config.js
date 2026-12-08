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
import Helpers from './src/_gen/helpers.js';

function getDateOnly(value, inputPath, fieldName) {
  const dateValue = value instanceof Date
    ? Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 10) : null
    : typeof value === "string"
      ? value.match(/^(\d{4}-\d{2}-\d{2})(?:$|[T\s])/)?.[1] ?? null
      : null;
  const parsedDate = dateValue ? new Date(`${dateValue}T00:00:00.000Z`) : null;

  if (
    !dateValue ||
    !parsedDate ||
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== dateValue
  ) {
    throw new Error(
      `${inputPath} must have a valid YYYY-MM-DD value in "${fieldName}".`
    );
  }

  return dateValue;
}

export default async function(eleventyConfig) {
  eleventyConfig.addPlugin(pugPlugin);

  eleventyConfig.addPassthroughCopy({ "theme/assets": "assets/theme" });
  eleventyConfig.addPassthroughCopy({
    "src/front/register-service-worker.js": "assets/front/register-service-worker.js",
  });

  eleventyConfig.addDataExtension("yml", yaml.load);
  eleventyConfig.addGlobalData("site", {
    url: new URL(process.env.SITE_URL || "http://localhost/").origin,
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
  const sitemapListings = renderingMappings.flatMap((entry) => {
    if (!entry.collection) return [];

    const listings = [];
    if (entry.listing?.pagination?.size > 0) {
      listings.push({
        collection: `${entry.collection}${entry["date-split"] ? "Upcoming" : ""}`,
        path: entry.listing.path.replace(/^\/+|\/+$/g, ""),
        pageSize: entry.listing.pagination.size,
      });
    }
    if (entry["past-listing"]?.pagination?.size > 0) {
      listings.push({
        collection: `${entry.collection}Past`,
        path: entry["past-listing"].path.replace(/^\/+|\/+$/g, ""),
        pageSize: entry["past-listing"].pagination.size,
      });
    }
    return listings;
  });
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

        return buildFolderPages(resources, folderListing);
      });

      eleventyConfig.addTemplate(
        `${folderListing.path.replace(/^\/+|\/+$/g, "")}/index.11ty.js`,
        createFolderListingsTemplate({
          layout: folderListing.layout,
          collection: folderCollection,
          metadata: folderListing.folders
        })
      );
    }

    if (map.listing) {
      if (!map.collection) {
        throw new Error(`Mapping for "${map.source}" has a listing but no collection.`);
      }

      const listingCollection = `${map.collection}${map["date-split"] ? "Upcoming" : ""}`;
      eleventyConfig.addTemplate(`${map.listing.path}/index.md`, "", {
        layout: `layouts/${map.listing.layout}.pug`,
        pagination: {
          ...map.listing.pagination,
          data: `collections.${listingCollection}`,
          alias: map.collection,
        },
      });
    }

    if (map["past-listing"]) {
      if (!map.collection || !map["date-split"]) {
        throw new Error(`Past listing for "${map.source}" requires a collection with date-split.`);
      }

      const pastListing = map["past-listing"];
      eleventyConfig.addTemplate(`${pastListing.path}/index.md`, "", {
        layout: `layouts/${pastListing.layout}.pug`,
        pagination: {
          ...pastListing.pagination,
          data: `collections.${map.collection}Past`,
          alias: map.collection,
        },
      });
    }

    if (map.collection) {
      const listingTemplatePaths = new Set(
        [map.listing?.path, map["past-listing"]?.path]
          .filter(Boolean)
          .map((listingPath) =>
            `./content/${listingPath.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "")}/index.md`
          )
      );
      const getMappedItems = (collectionApi) => {
        const items = collectionApi.getAll().filter((item) => {
          const inputPath = item.inputPath.replace(/\\/g, "/");
          return (
            inputPath.startsWith(`./content/${map.source}/`) &&
            !listingTemplatePaths.has(inputPath)
          );
        });

        if (map.sortBy) {
          const direction = map.sortOrder === "desc" ? -1 : 1;
          items.sort((a, b) => {
            const left = a.data[map.sortBy];
            const right = b.data[map.sortBy];
            const compareAsDates =
              map.sortBy === "date" ||
              left instanceof Date ||
              right instanceof Date;
            if (compareAsDates) {
              const leftDate = left instanceof Date
                ? left.getTime()
                : typeof left === "string" && left.trim()
                  ? new Date(left).getTime()
                  : Number.NaN;
              const rightDate = right instanceof Date
                ? right.getTime()
                : typeof right === "string" && right.trim()
                  ? new Date(right).getTime()
                  : Number.NaN;
              if (Number.isFinite(leftDate) && Number.isFinite(rightDate)) {
                return direction * (leftDate - rightDate);
              }
            }
            return direction * String(left ?? "").localeCompare(String(right ?? ""));
          });
        }

        return items;
      };

      eleventyConfig.addCollection(map.collection, getMappedItems);

      if (map["date-split"]) {
        const dateField = map["date-split"];
        const today = new Date().toISOString().slice(0, 10);
        const createDateCollection = (upcoming) => (collectionApi) =>
          getMappedItems(collectionApi)
            .map((item) => ({
              item,
              date: new Date(item.data[dateField]),
            }))
            .filter(({ date }) => upcoming ? date >= today : date < today)
            .sort((a, b) =>
              upcoming
                ? a.date.localeCompare(b.date)
                : b.date.localeCompare(a.date)
            )
            .map(({ item }) => item);

        eleventyConfig.addCollection(
          `${map.collection}Upcoming`,
          createDateCollection(true)
        );
        eleventyConfig.addCollection(
          `${map.collection}Past`,
          createDateCollection(false)
        );
      }
    }
  }

  eleventyConfig.addGlobalData("eleventyComputed", () => computeData(renderingMappings));
  
  eleventyConfig.addGlobalData("helpers", Helpers);

  const main = yaml.load(
    await readFile("config/main.yml", "utf8")
  );
  // Configure Markdown renderer
  customMarkdownEngine(eleventyConfig, main);

  return {
    passthroughFileCopy: true,
    markdownTemplateEngine: "liquid",
    templateFormats: ["html", "pug", "md", "11ty.js"],
    dir: {
      input: "content",
      output: "_site",
      includes: "../theme/_includes",
      data: "../config/",
    },
  };
};
