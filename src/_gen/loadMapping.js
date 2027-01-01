import { readdir, readFile } from "node:fs/promises";
import yaml from "js-yaml";
import { collectionViewCollectionName } from "./collectionViews.js";

let mappingPromise;

const collectionViewNamePattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const collectionViewOperators = new Set([
    "eq",
    "ne",
    "in",
    "not-in",
    "contains",
    "exists",
    "not-exists",
    "lt",
    "lte",
    "gt",
    "gte",
]);

function isScalarValue(value) {
    return (
        (typeof value === "string" && value.trim().length > 0) ||
        (typeof value === "number" && Number.isFinite(value)) ||
        typeof value === "boolean" ||
        (value instanceof Date && Number.isFinite(value.getTime()))
    );
}

function validateViewListing(listing, label) {
    if (
        !listing ||
        typeof listing !== "object" ||
        Array.isArray(listing) ||
        typeof listing.path !== "string" ||
        !listing.path.trim() ||
        typeof listing.layout !== "string" ||
        !listing.layout.trim() ||
        !Number.isSafeInteger(listing.pagination?.size) ||
        listing.pagination.size <= 0 ||
        (Object.hasOwn(listing.pagination, "generatePageOnEmptyData") &&
            typeof listing.pagination.generatePageOnEmptyData !== "boolean")
    ) {
        throw new Error(`${label} must define path, layout, and a positive pagination size.`);
    }
}

function validateCollectionView(name, view, entry, label) {
    if (!collectionViewNamePattern.test(name)) {
        throw new Error(`${label} collection-views names must be lowercase kebab-case.`);
    }
    if (!view || typeof view !== "object" || Array.isArray(view)) {
        throw new Error(`${label} collection view "${name}" must be an object.`);
    }

    const where = view.where;
    if (
        !where ||
        typeof where !== "object" ||
        Array.isArray(where) ||
        typeof where.field !== "string" ||
        !where.field.trim() ||
        typeof where.operator !== "string" ||
        !collectionViewOperators.has(where.operator)
    ) {
        throw new Error(`${label} collection view "${name}" must define a field and supported operator.`);
    }

    if (["exists", "not-exists"].includes(where.operator)) {
        if (Object.hasOwn(where, "value")) {
            throw new Error(`${label} collection view "${name}" operator "${where.operator}" does not take a value.`);
        }
    } else if (["in", "not-in"].includes(where.operator)) {
        if (
            !Array.isArray(where.value) ||
            where.value.length === 0 ||
            where.value.some((value) => !isScalarValue(value))
        ) {
            throw new Error(`${label} collection view "${name}" operator "${where.operator}" requires a non-empty list of scalar values.`);
        }
    } else if (!isScalarValue(where.value)) {
        throw new Error(`${label} collection view "${name}" operator "${where.operator}" requires a scalar value.`);
    }

    if (Object.hasOwn(view, "sortBy") && (typeof view.sortBy !== "string" || !view.sortBy.trim())) {
        throw new Error(`${label} collection view "${name}" sortBy must be a non-empty field name.`);
    }
    if (
        Object.hasOwn(view, "sortOrder") &&
        ((!view.sortBy && !entry.sortBy) || !["asc", "desc"].includes(view.sortOrder))
    ) {
        throw new Error(`${label} collection view "${name}" sortOrder must be "asc" or "desc" and requires sortBy.`);
    }

    if (Object.hasOwn(view, "listing")) {
        validateViewListing(view.listing, `${label} collection view "${name}" listing`);
    }
}

function validateMappingEntry(entry, filePath) {
    const label = `mapping file "${filePath}"`;
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw new Error(`${label} must contain a mapping object.`);
    }

    const renderFields = ["permalink", "layout", "collection", "date-prefixed", "listing", "past-listing", "date-split", "collection-views", "tag-listing", "folder-listing", "sortBy", "sortOrder", "index-as-root"];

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

    if (Object.hasOwn(entry, "collection-views")) {
        const views = entry["collection-views"];
        if (!entry.collection) {
            throw new Error(`${label} collection-views requires a collection.`);
        }
        if (!views || typeof views !== "object" || Array.isArray(views)) {
            throw new Error(`${label} collection-views must be an object keyed by view name.`);
        }

        const reservedCollectionNames = new Set();
        if (entry["tag-listing"]) {
            reservedCollectionNames.add(`${entry.collection}Tags`);
        }
        if (entry["folder-listing"]) {
            reservedCollectionNames.add(`${entry.collection}Folders`);
        }
        if (entry["date-split"]?.["ante-listing"]) {
            reservedCollectionNames.add(`${entry.collection}Ante`);
        }
        if (entry["date-split"]?.["post-listing"]) {
            reservedCollectionNames.add(`${entry.collection}Post`);
        }

        for (const [name, view] of Object.entries(views)) {
            validateCollectionView(name, view, entry, label);
            const collectionName = collectionViewCollectionName(entry.collection, name);
            if (reservedCollectionNames.has(collectionName)) {
                throw new Error(`${label} collection view "${name}" conflicts with another derived collection.`);
            }
            reservedCollectionNames.add(collectionName);
        }
    }

    if (Object.hasOwn(entry, "date-split")) {
        const dateSplit = entry["date-split"];
        if (!entry.collection) {
            throw new Error(`${label} date-split requires a collection.`);
        }
        if (
            !dateSplit ||
            typeof dateSplit !== "object" ||
            Array.isArray(dateSplit) ||
            typeof dateSplit.key !== "string" ||
            !dateSplit.key.trim()
        ) {
            throw new Error(`${label} date-split must be an object with a non-empty key.`);
        }

        const validateSplitListing = (fieldName) => {
            if (!Object.hasOwn(dateSplit, fieldName)) return;
            validateViewListing(dateSplit[fieldName], `${label} date-split ${fieldName}`);
        };

        validateSplitListing("ante-listing");
        validateSplitListing("post-listing");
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
