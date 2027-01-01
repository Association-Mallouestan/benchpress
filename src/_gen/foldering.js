function folderNames(item) {
    if (item.data.folders === undefined) return [];
    if (!Array.isArray(item.data.folders)) {
        throw new Error(`${item.inputPath} front matter folders must be a list of folder names.`);
    }

    return [...new Set(item.data.folders.map((folder, index) => {
        if (typeof folder !== "string" || !folder.trim()) {
            throw new Error(`${item.inputPath} folders entry ${index + 1} must be a non-empty string.`);
        }
        return folder.trim();
    }))];
}

export function folderSlug(folder) {
    const slug = folder
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

    if (!slug) {
        throw new Error(`Folder "${folder}" cannot be converted to a URL slug.`);
    }

    return slug;
}

export function folderUrl(folder, listingPath) {
    const path = listingPath.replace(/^\/+|\/+$/g, "");
    return `/${path}/${folderSlug(folder)}/`;
}

export function buildFolderPages(resources, folderListing) {
    const pages = new Map();
    const listingPath = folderListing.path;

    // WORK FROM FOLDERLISTING

    for (const resource of resources) {
        for (const name of folderNames(resource)) {
            const slug = folderSlug(name);
            const page = pages.get(slug);
            if (page && page.name !== name) {
                throw new Error(`Folders "${page.name}" and "${name}" resolve to the same URL slug "${slug}".`);
            }

            if (page) {
                page.resources.push(resource);
            } else {
                pages.set(slug, { name, slug, resources: [resource] });
            }
        }
    }

    return [...pages.values()]
        .sort((left, right) => left.name.localeCompare(right.name))
        .map((page) => ({
            ...page,
            url: folderUrl(page.name, listingPath),
            resources: page.resources.sort((left, right) =>
                new Date(right.data.date || 0) - new Date(left.data.date || 0)
            ),
            metadata: folderListing?.folders?.[page.name]
        }));
}
