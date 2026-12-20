import pugPlugin from "@11ty/eleventy-plugin-pug";
import yaml from "js-yaml";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import computeData, { isHttpUrl } from './src/_gen/computeData.js';
import { loadMapping } from './src/_gen/loadMapping.js';
import createPermalinkData from './src/_gen/permalink.js';
import CacheCollections from './src/cache-collections.11ty.js';
import customMarkdownEngine from './src/_gen/customMarkdownEngine.js';
import Sitemap from './src/sitemap.11ty.js';
import Helpers from './src/_gen/helpers.js';
import preprocessing from './src/_gen/preprocessing.js';
import manageRobotsTxt from './src/_gen/robots.js';
import manage404 from './src/_gen/manage404.js';
import manageRenderingMapping from './src/_gen/manageRenderingMapping.js';


export function loadYamlDirectory(dirPath) {
  const dataByFileName = {};

  if (!fs.existsSync(dirPath)) {
    return dataByFileName;
  }

  // Sort filenames alphabetically so iteration order is deterministic
  const files = fs
    .readdirSync(dirPath, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(ya?ml)$/i.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  for (const file of files) {
    const fullPath = path.join(dirPath, file);
    const fileKey = path.parse(file).name; // "carpentry.yaml" -> "carpentry"
    const rawContent = fs.readFileSync(fullPath, "utf8");

    // yaml.load returns undefined for empty files; fallback to null or {}
    dataByFileName[fileKey] = yaml.load(rawContent) ?? null;
  }

  return dataByFileName;
}


export default async function (eleventyConfig) {

  console.debug("============== Benchpress ==============");
  console.debug("> Getting ready to do the heavy lifting...");

  const main = yaml.load(
    await readFile("config/main.yml", "utf8")
  );
  const site = {
    url: new URL(process.env.SITE_URL || main["site-url"] || "http://localhost/").origin,
    basePath: process.env.SITE_BASE_PATH || main["base-path"] || "/"
  };
  console.debug(`  * Loaded main config from config/main.yml`);

  const cdata = loadYamlDirectory("config/data");
  eleventyConfig.addGlobalData("data", cdata);

  eleventyConfig.addPlugin(pugPlugin);

  eleventyConfig.addPassthroughCopy({ "theme/assets": "assets/theme" });

  await preprocessing(eleventyConfig)

  eleventyConfig.addDataExtension("yml", yaml.load);
  eleventyConfig.addGlobalData("site", site);
  console.debug(`  * Added global site data`);
  console.debug(`    -> Site URL: ${eleventyConfig.globalData.site.url}`);
  console.debug(`    -> Base Path: ${eleventyConfig.globalData.site.basePath}`);

  // Add dynamic mapping and layout data
  const mapping = await loadMapping();
  const passthroughMappings = mapping.filter((entry) => entry["passthrough-copy"] === true);
  const renderingMappings = mapping.filter((entry) => entry["passthrough-copy"] !== true);
  console.debug(`  * Loaded ${renderingMappings.length} rendering mappings and ${passthroughMappings.length} passthrough mappings from config/mappings/`);

  const virtualResources = yaml.load(
    await readFile("config/virtual.yml", "utf8")
  );
  if (!Array.isArray(virtualResources)) {
    throw new Error("config/virtual.yml must contain a list of virtual resources.");
  }
  if (virtualResources.length > 0) {
    console.debug(`  * Adding ${virtualResources.length} virtual resources from config/virtual.yml`);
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
      console.debug(`    -> Added virtual resource ${index + 1} for collection ${resource.collection} with external URL ${resource["external-url"]}`);
    }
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

  if (main["front-caching"]) {
    console.debug(`  * Front-end caching is enabled, setting up service worker and cache configuration`);
    eleventyConfig.addPassthroughCopy({
      "src/front/register-service-worker.js": "assets/front/register-service-worker.js",
    });
    console.debug(`    -> Making service worker registration available for front-end caching`);

    console.debug(`    -> Setting up front-end caching configuration `);
    const themeCacheConfig = yaml.load(await readFile("theme/cache.yaml", "utf8"));
    const precacheUrls = themeCacheConfig.precache || [];
    console.debug(`      - Loaded theme side cache configuration from theme/cache.yaml`);

    const cacheCollections = main["front-caching"]?.collections ?? [];
    const sitemapPageLimit = main["front-caching"]?.["sitemap-page-limit"];
    const expiry = main["front-caching"]?.expiry;
    const cachePrefix = main["front-caching"]?.["cache-prefix"] ?? "static-site-";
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
    console.debug(`      - Checked the main cache configuration from main.yaml`);

    eleventyConfig.addGlobalData("cacheCollections", [...new Set(cacheCollections)]);
    eleventyConfig.addTemplate("cache-collections.11ty.js", CacheCollections);
    console.debug(`    -> Added cache collections global data and template for front-end caching`);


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
    console.debug(`    -> Injected cache configuration into service worker and added it as a template with permalink /sw.js`);
  }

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

  manageRenderingMapping(eleventyConfig, renderingMappings);

  // Manage 404 page based on an expected 404.md file in /content
  await manage404(eleventyConfig, main);

  
  eleventyConfig.addGlobalData("eleventyComputed", () => computeData(renderingMappings));
  
  eleventyConfig.addGlobalData("helpers", Helpers);
  
  // Configure Markdown renderer
  customMarkdownEngine(eleventyConfig, main);
  
  // Register the robots.txt manager
  manageRobotsTxt(eleventyConfig, {main,site})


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
