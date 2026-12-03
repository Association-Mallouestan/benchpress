export function getTagNames(tags, collectionName) {
    if (!Array.isArray(tags)) return [];

    return [...new Set(tags
        .filter((tag) => typeof tag === "string" && tag.trim())
        .map((tag) => tag.trim())
        .filter((tag) => tag !== collectionName))];
}

export function tagSlug(tag) {
    const slug = tag
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

    if (!slug) {
        throw new Error(`Tag "${tag}" cannot be converted to a URL slug.`);
    }

    return slug;
}

export function tagUrl(tag, listingPath) {
    const path = listingPath.replace(/^\/+|\/+$/g, "");
    return `/${path}/${tagSlug(tag)}/`;
}

export function getTagData(tags, collectionName, tagMetadata = {}) {
    return getTagNames(tags, collectionName).map((name) => ({
        name,
        slug: tagSlug(name),
        metadata: tagMetadata[name] ?? {},
    }));
}

export function buildTagPages(articles, collectionName, listingPath, tagMetadata = {}) {
    const pages = new Map();

    for (const article of articles) {
        for (const name of getTagNames(article.data.tags, collectionName)) {
            const slug = tagSlug(name);
            const page = pages.get(slug);
            if (page && page.name !== name) {
                throw new Error(`Tags "${page.name}" and "${name}" resolve to the same URL slug "${slug}".`);
            }

            if (page) {
                page.articles.push(article);
            } else {
                pages.set(slug, { name, slug, articles: [article] });
            }
        }
    }

    return [...pages.values()]
        .sort((left, right) => left.name.localeCompare(right.name))
        .map((page) => ({
            ...page,
            url: tagUrl(page.name, listingPath),
            metadata: tagMetadata[page.name] ?? {},
            articles: page.articles.sort((left, right) =>
                new Date(right.data.date || 0) - new Date(left.data.date || 0)
            ),
        }));
}
