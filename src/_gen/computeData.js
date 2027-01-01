import { getTagData, getTagNames, tagUrl } from "./tagging.js";
import { folderUrl } from "./foldering.js";

export default function computeData(mapping) {
    const getMapping = (data) => {
        const inputPath = data.page.inputPath.replace(/\\/g, "/");
        return mapping.find((map) => inputPath.startsWith(`./content/${map.source}/`));
    };

    return {
        title: (data) => data.tagPage?.metadata?.title || data.tagPage?.name || data.title,

        tags: (data) => {
            const map = getMapping(data);
            const tags = Array.isArray(data.tags) ? data.tags : [];
            const mappingTags = map?.collection ? [map.collection] : [];
            return [...new Set([...tags, ...mappingTags])];
        },

        tagLinks: (data) => {
            const map = getMapping(data);
            const tagListing = map?.["tag-listing"];
            if (!tagListing) return [];

            const tags = getTagNames(data.tags, map.collection);
            return tags.map((name) => ({
                name,
                url: tagUrl(name, tagListing.path),
            }));
        },

        tagData: (data) => {
            const map = getMapping(data);
            const tagData = getTagData(
                data.tags,
                map?.collection,
                map?.["tag-listing"]?.tags
            );
            return tagData;
        },

        folderData: (data) => {
            const map = getMapping(data);
            if (!map?.collection || !map["folder-listing"]) return [];

            const inputPath = data.page.inputPath.replace(/\\/g, "/");
            const folders = data.collections?.[`${map.collection}Folders`] ?? [];

            return folders.flatMap((folder) => {
                const currentIndex = folder.resources.findIndex((resource) =>
                    resource.inputPath.replace(/\\/g, "/") === inputPath
                );
                if (currentIndex === -1) return [];

                return [{
                    name: folder.name,
                    slug: folder.slug,
                    url: folder.url,
                    count: folder.resources.length,
                    resources: folder.resources,
                    currentIndex,
                    previous: folder.resources[currentIndex - 1] ?? null,
                    next: folder.resources[currentIndex + 1] ?? null,
                    metadata: map["folder-listing"].folders ?? null
                }];
            });
        },

        layout: (data) => {
            if (data.layout) return data.layout;

            const map = getMapping(data);
            return map ? `layouts/${map.layout}.pug` : undefined;
        }
    }
}

export function computePermalink(mapping, data) {
    if (Object.hasOwn(data, "external-url")) {
        if (!isHttpUrl(data["external-url"])) {
            throw new Error(`Invalid external-url: "${data["external-url"]}". Expected an absolute HTTP(S) URL.`);
        }
        return false;
    }

    const inputPath = data.page.inputPath.replace(/\\/g, "/");

    const tagListing = mapping.find((entry) => {
        const listingPath = entry["tag-listing"]?.path?.replace(/^\/+|\/+$/g, "");
        return listingPath && inputPath === `./content/${listingPath}/index.11ty.js`;
    });
    if (tagListing && typeof data.tagPage?.slug === "string") {
        return tagUrl(data.tagPage.name, tagListing["tag-listing"].path);
    }

    const folderListing = mapping.find((entry) => {
        const listingPath = entry["folder-listing"]?.path?.replace(/^\/+|\/+$/g, "");
        return listingPath && inputPath === `./content/${listingPath}/index.11ty.js`;
    });
    if (folderListing && typeof data.folderPage?.slug === "string") {
        return folderUrl(data.folderPage.name, folderListing["folder-listing"].path);
    }

    const isListingTemplate = mapping.some((entry) => {
        const listingPaths = [
            entry.listing?.path,
            entry["past-listing"]?.path,
            ...Object.values(entry["collection-views"] ?? {}).map(
                (view) => view.listing?.path
            ),
            entry["date-split"]?.["ante-listing"]?.path,
            entry["date-split"]?.["post-listing"]?.path,
        ]
            .filter(Boolean)
            .map((listingPath) => listingPath.replace(/^\/+|\/+$/g, ""));
        return listingPaths.some(
            (listingPath) => inputPath === `./content/${listingPath}/index.md`
        );
    });
    if (isListingTemplate) return undefined;

    const map = mapping.find((entry) => inputPath.startsWith(`./content/${entry.source}/`));

    if (!map?.permalink) return undefined;

    const isIndexFile = /(?:^|\/)index\.[^/]+$/i.test(inputPath);
    const isPage = !map.collection;
    const slug = isIndexFile && (isPage || map["index-as-root"]) ? "" : data.page.fileSlug;
    let permalink = map.permalink.replace(":slug", slug);

    if (!permalink.endsWith("/") && !/\.[^/]+$/.test(permalink)) {
        permalink += "/";
    }

    return permalink;
}

export function isHttpUrl(value) {
    if (typeof value !== "string") return false;

    try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:";
    } catch {
        return false;
    }
}