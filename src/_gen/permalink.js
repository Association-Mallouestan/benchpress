import { computePermalink } from "./computeData.js";

function computePaginationPermalink(data) {
    const pageNumber = data.pagination?.pageNumber;
    if (!Number.isInteger(pageNumber) || pageNumber < 0) return undefined;

    const inputPath = data.page.inputPath.replace(/\\/g, "/");
    const route = inputPath
        .replace(/^\.\/content/, "")
        .replace(/\.[^/.]+$/, "")
        .replace(/\/index$/i, "");
    const baseRoute = route ? `${route.replace(/\/+$/, "")}/` : "/";

    return pageNumber === 0 ? baseRoute : `${baseRoute}${pageNumber}/`;
}

export default function createPermalinkData(mapping) {
    return (data) =>
        computePermalink(mapping, data) ?? computePaginationPermalink(data);
}
