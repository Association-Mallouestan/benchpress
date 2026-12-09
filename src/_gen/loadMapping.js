import { readdir, readFile } from "node:fs/promises";
import yaml from "js-yaml";

let mappingPromise;

function validateMappingEntry(entry, filePath) {
    const label = `mapping file "${filePath}"`;
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw new Error(`${label} must contain a mapping object.`);
    }

    const renderFields = ["permalink", "layout", "collection", "date-prefixed", "listing", "past-listing", "date-split", "tag-listing", "folder-listing", "sortBy", "sortOrder", "index-as-root"];

    if (typeof entry.source !== "string" || !entry.source.trim()) {
        throw new Error(`${label} must specify a non-empty source.`);
    }
    if (Object.hasOwn(entry, "passthrough-copy") && typeof entry["passthrough-copy"] !== "boolean") {
        throw new Error(`${label} passthrough-copy must be a boolean.`);
    }
    if (Object.hasOwn(entry, "index-as-root") && typeof entry["index-as-root"] !== "boolean") {
        throw new Error(`${label} index-as-root must be a boolean.`);
    }
    if (Object.hasOwn(entry, "sortBy") && (typeof entry.sortBy !== "string" || !entry.sortBy.trim())) {
        throw new Error(`${label} sortBy must be a non-empty field name.`);
    }
    if (
        Object.hasOwn(entry, "sortOrder") &&
        (!entry.sortBy || !["asc", "desc"].includes(entry.sortOrder))
    ) {
        throw new Error(`${label} sortOrder must be "asc" or "desc" and requires sortBy.`);
    }

    if (entry["passthrough-copy"] === true) {
        if (typeof entry.output !== "boolean") {
            throw new Error(`${label} must set output to true or false for passthrough copying.`);
        }
        const source = entry.source
            .replace(/\\/g, "/")
            .replace(/^\/+|\/+$/g, "");
        if (!source || source.split("/").some((part) => part === "." || part === "..")) {
            throw new Error(`${label} passthrough source must be a path inside content/.`);
        }
        if (typeof entry.destination !== "string" || !entry.destination.trim()) {
            throw new Error(`${label} must specify a non-empty destination for passthrough copying.`);
        }
        const destination = entry.destination
            .replace(/\\/g, "/")
            .replace(/^\/+|\/+$/g, "");
        if (!destination || destination.split("/").some((part) => part === "." || part === "..")) {
            throw new Error(`${label} destination must be a path inside the output directory.`);
        }

        const conflictingField = renderFields.find((field) => Object.hasOwn(entry, field));
        if (conflictingField) {
            throw new Error(`${label} cannot combine passthrough copying with the rendering field "${conflictingField}".`);
        }
    } else if (Object.hasOwn(entry, "destination")) {
        throw new Error(`${label} destination is only valid when passthrough-copy is true.`);
    }

    if (Object.hasOwn(entry, "tag-listing")) {
        const tagListing = entry["tag-listing"];
        if (!entry.collection) {
            throw new Error(`${label} tag-listing requires a collection.`);
        }
        if (
            !tagListing ||
            typeof tagListing !== "object" ||
            Array.isArray(tagListing) ||
            typeof tagListing.path !== "string" ||
            !tagListing.path.trim() ||
            typeof tagListing.layout !== "string" ||
            !tagListing.layout.trim()
        ) {
            throw new Error(`${label} tag-listing must define non-empty path and layout values.`);
        }

        if (Object.hasOwn(tagListing, "tags")) {
            const tags = tagListing.tags;
            if (!tags || typeof tags !== "object" || Array.isArray(tags)) {
                throw new Error(`${label} tag-listing tags must be an object keyed by tag name.`);
            }

            for (const [name, metadata] of Object.entries(tags)) {
                if (!name.trim()) {
                    throw new Error(`${label} tag-listing tag names must be non-empty.`);
                }
                if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
                    throw new Error(`${label} metadata for tag "${name}" must be an object.`);
                }
                if (Object.hasOwn(metadata, "description") && typeof metadata.description !== "string") {
                    throw new Error(`${label} description for tag "${name}" must be a string.`);
                }
                if (Object.hasOwn(metadata, "title") && typeof metadata.title !== "string") {
                    throw new Error(`${label} title for tag "${name}" must be a string.`);
                }
                if (
                    Object.hasOwn(metadata, "hue") &&
                    (typeof metadata.hue !== "number" || !Number.isFinite(metadata.hue) || metadata.hue < 0 || metadata.hue > 360)
                ) {
                    throw new Error(`${label} hue for tag "${name}" must be a number from 0 to 360.`);
                }
            }
        }
    }

    if (Object.hasOwn(entry, "folder-listing")) {
        const folderListing = entry["folder-listing"];
        if (!entry.collection) {
            throw new Error(`${label} folder-listing requires a collection.`);
        }
        if (
            !folderListing ||
            typeof folderListing !== "object" ||
            Array.isArray(folderListing) ||
            typeof folderListing.path !== "string" ||
            !folderListing.path.trim() ||
            typeof folderListing.layout !== "string" ||
            !folderListing.layout.trim()
        ) {
            throw new Error(`${label} folder-listing must define non-empty path and layout values.`);
        }
    }

    if (Object.hasOwn(entry, "data-split") && Object.hasOwn(entry["date-split"], "key")) {
        if(Object.hasOwn(entry["date-split"], "ante-split")) {
            const anteListing = entry["date-split"]["ante-listing"];
            if (!entry.collection || !entry["date-split"]) {
                throw new Error(`${label} past-listing requires a collection with date-split.`);
            }
            if (
                !anteListing ||
                typeof anteListing !== "object" ||
                Array.isArray(anteListing) ||
                typeof anteListing.path !== "string" ||
                !anteListing.path.trim() ||
                typeof anteListing.layout !== "string" ||
                !anteListing.layout.trim() ||
                !Number.isSafeInteger(anteListing.pagination?.size) ||
                anteListing.pagination.size <= 0
            ) {
                throw new Error(`${label} past-listing must define path, layout, and a positive pagination size.`);
            }
        }

        if(Object.hasOwn(entry["date-split"], "post-listing")) {
            const postListing = entry["date-split"]["post-listing"];
            if (!entry.collection || !entry["date-split"]) {
                throw new Error(`${label} past-listing requires a collection with date-split.`);
            }
            if (
                !postListing ||
                typeof postListing !== "object" ||
                Array.isArray(postListing) ||
                typeof postListing.path !== "string" ||
                !postListing.path.trim() ||
                typeof postListing.layout !== "string" ||
                !postListing.layout.trim() ||
                !Number.isSafeInteger(postListing.pagination?.size) ||
                anteListing.pagination.size <= 0
            ) {
                throw new Error(`${label} past-listing must define path, layout, and a positive pagination size.`);
            }
        }
    }

    return entry;
}

export function loadMapping() {
    if (!mappingPromise) {
        const mappingsDirectory = new URL("../../config/mappings/", import.meta.url);
        mappingPromise = readdir(mappingsDirectory, { withFileTypes: true })
            .then((entries) => entries
                .filter((entry) => entry.isFile() && /\.ya?ml$/i.test(entry.name))
                .map((entry) => entry.name)
                .sort())
            .then(async (fileNames) => {
                if (fileNames.length === 0) {
                    throw new Error("config/mappings/ must contain at least one YAML mapping file.");
                }

                return Promise.all(fileNames.map(async (fileName) => {
                    const filePath = `config/mappings/${fileName}`;
                    const contents = await readFile(new URL(fileName, mappingsDirectory), "utf8");
                    return validateMappingEntry(yaml.load(contents), filePath);
                }));
            })
            .catch((error) => {
                console.error("Failed to read, parse, or validate config/mappings/*.yml:", error);
                throw error;
            });
    }

    return mappingPromise;
}
