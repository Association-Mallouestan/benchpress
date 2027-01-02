const optionAliases = Object.freeze({
  "site-url": "siteUrl",
  "base-path": "basePath",
  "date-timezone": "dateTimezone",
  "404-page": "pageNotFound",
  "front-caching": "frontCaching",
  "date-prefixed": "datePrefixed",
  "date-split": "dateSplit",
  "past-listing": "pastListing",
  "collection-views": "collectionViews",
  "group-by": "groupBy",
  "passthrough-copy": "passthroughCopy",
  "index-as-root": "indexAsRoot",
  "tag-listing": "tagListing",
  "folder-listing": "folderListing",
  "ante-listing": "anteListing",
  "post-listing": "postListing",
  "sort-by": "sortBy",
  "sort-order": "sortOrder",
  "generate-page-on-empty-data": "generatePageOnEmptyData",
  "cache-prefix": "cachePrefix",
  "sitemap-page-limit": "sitemapPageLimit",
  "default-seconds": "defaultSeconds",
  "images-seconds": "imagesSeconds",
});

function normalizeCollectionViewName(name) {
  return name.replace(/-([a-z0-9])/g, (_, character) => character.toUpperCase());
}

function normalizeNamedConfigs(configs, normalizeName = (name) => name) {
  const normalized = {};
  for (const [name, config] of Object.entries(configs)) {
    const normalizedName = normalizeName(name);
    if (Object.hasOwn(normalized, normalizedName)) {
      throw new Error(`Duplicate configuration name after compatibility normalization: "${normalizedName}".`);
    }
    normalized[normalizedName] = normalizeLegacyOptionKeys(config);
  }
  return normalized;
}

export function normalizeLegacyOptionKeys(value) {
  if (Array.isArray(value)) return value.map(normalizeLegacyOptionKeys);
  if (!value || typeof value !== "object" || value instanceof Date) return value;

  const normalized = {};
  for (const [key, nestedValue] of Object.entries(value)) {
    const alias = optionAliases[key];
    if (!alias) continue;
    if (
      alias === "groupBy" &&
      nestedValue &&
      typeof nestedValue === "object" &&
      !Array.isArray(nestedValue)
    ) {
      normalized[alias] = normalizeNamedConfigs(nestedValue);
    } else if (
      alias === "collectionViews" &&
      nestedValue &&
      typeof nestedValue === "object" &&
      !Array.isArray(nestedValue)
    ) {
      normalized[alias] = normalizeNamedConfigs(nestedValue, normalizeCollectionViewName);
    } else if (["metadata", "tags", "folders"].includes(alias)) {
      normalized[alias] = nestedValue;
    } else {
      normalized[alias] = normalizeLegacyOptionKeys(nestedValue);
    }
  }
  for (const [key, nestedValue] of Object.entries(value)) {
    if (optionAliases[key]) continue;
    if (
      key === "groupBy" &&
      nestedValue &&
      typeof nestedValue === "object" &&
      !Array.isArray(nestedValue)
    ) {
      normalized[key] = normalizeNamedConfigs(nestedValue);
    } else if (
      key === "collectionViews" &&
      nestedValue &&
      typeof nestedValue === "object" &&
      !Array.isArray(nestedValue)
    ) {
      normalized[key] = normalizeNamedConfigs(nestedValue, normalizeCollectionViewName);
    } else if (["metadata", "tags", "folders"].includes(key)) {
      normalized[key] = nestedValue;
    } else {
      normalized[key] = normalizeLegacyOptionKeys(nestedValue);
    }
  }

  if (normalized.where?.operator === "not-in") normalized.where.operator = "notIn";
  if (normalized.where?.operator === "not-exists") normalized.where.operator = "notExists";
  return normalized;
}

export function normalizeLegacyGrouping(entry) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;

  const groupBy = { ...(entry.groupBy ?? {}) };
  const { tagListing, folderListing, ...mapping } = entry;

  if (tagListing && !groupBy.tags) {
    groupBy.tags = {
      path: tagListing.path,
      layout: tagListing.layout,
      ...(tagListing.sortBy === undefined ? {} : { sortBy: tagListing.sortBy }),
      ...(tagListing.sortOrder === undefined ? {} : { sortOrder: tagListing.sortOrder }),
      ...(tagListing.tags === undefined ? {} : { metadata: tagListing.tags }),
    };
  }
  if (folderListing && !groupBy.folders) {
    groupBy.folders = {
      path: folderListing.path,
      layout: folderListing.layout,
      ...(folderListing.sortBy === undefined ? {} : { sortBy: folderListing.sortBy }),
      ...(folderListing.sortOrder === undefined ? {} : { sortOrder: folderListing.sortOrder }),
      ...(folderListing.folders === undefined ? {} : { metadata: folderListing.folders }),
    };
  }

  return tagListing || folderListing ? { ...mapping, groupBy } : entry;
}
