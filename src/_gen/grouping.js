import { sortCollectionItems } from "./collectionViews.js";

export function groupByCollectionName(collection, key) {
    return `${collection}${key[0].toUpperCase()}${key.slice(1)}`;
}

export function groupSlug(value) {
    const slug = value
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

    if (!slug) {
        throw new Error(`Group value "${value}" cannot be converted to a URL slug.`);
    }

    return slug;
}

export function groupUrl(value, listingPath) {
    const cleanPath = listingPath.replace(/^\/+|\/+$/g, "");
    return `/${cleanPath}/${groupSlug(value)}/`;
}

export function getGroupValues(data, key, collectionName = null) {
    const rawValue = data?.[key];
    if (rawValue === undefined || rawValue === null) return [];

    let candidates;
    if (Array.isArray(rawValue)) {
        candidates = rawValue;
    } else if (typeof rawValue === "string") {
        candidates = [rawValue];
    } else {
        throw new Error(
            `Front matter field "${key}" must be a string or a list of strings.`
        );
    }

    return [...new Set(candidates
        .map((value, index) => {
            if (typeof value !== "string" || !value.trim()) {
                throw new Error(
                    `Front matter field "${key}" entry ${index + 1} must be a non-empty string.`
                );
            }
            return value.trim();
        })
        .filter((value) => !(key === "tags" && collectionName && value === collectionName)))];
}

export function getGroupConfigs(mapping) {
    return Object.entries(mapping.groupBy ?? {}).map(([key, config]) => {
        const sortBy = config.sortBy ?? mapping.sortBy ?? "date";
        const defaultSortOrder =
            config.sortBy && config.sortBy !== mapping.sortBy
                ? "asc"
                : (mapping.sortOrder ?? (sortBy === "date" ? "desc" : "asc"));
        const sortOrder = config.sortOrder ?? defaultSortOrder;

        return {
            key,
            collectionName: groupByCollectionName(mapping.collection, key),
            path: config.path,
            layout: config.layout,
            sortBy,
            sortOrder,
            metadata: config.metadata ?? {},
        };
    });
}

export function buildGroupPages(items, groupConfig, collectionName = null) {
    const {
        key,
        path: listingPath,
        sortBy = "date",
        sortOrder = "desc",
        metadata: groupMetadata = {},
    } = groupConfig;
    const pages = new Map();

    for (const item of items) {
        let values;
        try {
            values = getGroupValues(item.data, key, collectionName);
        } catch (error) {
            throw new Error(`${item.inputPath} ${error.message}`, { cause: error });
        }

        for (const name of values) {
            const slug = groupSlug(name);
            const page = pages.get(slug);
            if (page && page.name !== name) {
                throw new Error(
                    `Group "${key}" values "${page.name}" and "${name}" resolve to the same URL slug "${slug}".`
                );
            }

            if (page) {
                page.items.push(item);
            } else {
                pages.set(slug, { name, slug, key, items: [item] });
            }
        }
    }

    return [...pages.values()]
        .sort((left, right) => left.name.localeCompare(right.name))
        .map((page) => ({
            ...page,
            url: groupUrl(page.name, listingPath),
            metadata: groupMetadata[page.name] ?? {},
            items: sortCollectionItems([...page.items], sortBy, sortOrder),
        }));
}
