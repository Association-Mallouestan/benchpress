import { getGroupConfigs, groupUrl } from "./grouping.js";

export default function computeData(mapping) {
    const getMapping = (data) => {
        const inputPath = data.page.inputPath.replace(/\\/g, "/");
        return mapping.find((map) => inputPath.startsWith(`./content/${map.source}/`));
    };

    return {
        title: (data) => data.groupPage?.metadata?.title || data.groupPage?.name || data.title,

        groupData: (data) => {
            const map = getMapping(data);
            if (!map?.collection || !map.groupBy) return {};

            const inputPath = data.page.inputPath.replace(/\\/g, "/");
            const result = {};

            for (const groupConfig of getGroupConfigs(map)) {
                const groups = data.collections?.[groupConfig.collectionName] ?? [];
                const memberships = groups.flatMap((group) => {
                    const currentIndex = group.items.findIndex((item) =>
                        item.inputPath.replace(/\\/g, "/") === inputPath
                    );
                    if (currentIndex === -1) return [];

                    return [{
                        name: group.name,
                        slug: group.slug,
                        key: group.key,
                        url: group.url,
                        count: group.items.length,
                        items: group.items,
                        currentIndex,
                        previous: group.items[currentIndex - 1] ?? null,
                        next: group.items[currentIndex + 1] ?? null,
                        metadata: group.metadata ?? {},
                    }];
                });

                result[groupConfig.key] = memberships;
            }

            return result;
        },

        layout: (data) => {
            if (data.layout) return data.layout;

            const map = getMapping(data);
            return map?.layout ? `layouts/${map.layout}.pug` : undefined;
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

    for (const entry of mapping) {
        if (!entry.collection || !entry.groupBy) continue;
        for (const groupConfig of getGroupConfigs(entry)) {
            const listingPath = groupConfig.path.replace(/^\/+|\/+$/g, "");
            if (
                inputPath === `./content/${listingPath}/index.11ty.js` &&
                typeof data.groupPage?.slug === "string"
            ) {
                return groupUrl(data.groupPage.name, groupConfig.path);
            }
        }
    }

    const isListingTemplate = mapping.some((entry) => {
        const listingPaths = [
            entry.listing?.path,
            entry.pastListing?.path,
            ...Object.values(entry.collectionViews ?? {}).map(
                (view) => view.listing?.path
            ),
            entry.dateSplit?.anteListing?.path,
            entry.dateSplit?.postListing?.path,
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
    const slug = isIndexFile && (isPage || map.indexAsRoot) ? "" : data.page.fileSlug;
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