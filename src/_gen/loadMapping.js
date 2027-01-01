import { readdir, readFile } from "node:fs/promises";
import yaml from "js-yaml";
import { collectionViewCollectionName } from "./collectionViews.js";

let mappingPromise;

const collectionViewOperators = new Set([
    "eq",
    "ne",
    "in",
    "notIn",
    "contains",
    "exists",
    "notExists",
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

function validateCamelCaseKeys(value, label) {
    for (const key of Object.keys(value)) {
        if (!/^[a-z][a-zA-Z0-9]*$/.test(key)) {
            throw new Error(`${label} setting "${key}" must use camelCase.`);
        }
    }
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
    validateCamelCaseKeys(listing, label);
    validateCamelCaseKeys(listing.pagination, `${label} pagination`);
}

function validateCollectionView(name, view, entry, label) {
    if (!/^[a-z][a-zA-Z0-9]*$/.test(name)) {
        throw new Error(`${label} collectionViews names must be lower camelCase.`);
    }
    if (!view || typeof view !== "object" || Array.isArray(view)) {
        throw new Error(`${label} collection view "${name}" must be an object.`);
    }
    validateCamelCaseKeys(view, `${label} collection view "${name}"`);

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
    validateCamelCaseKeys(where, `${label} collection view "${name}" where`);

    if (["exists", "notExists"].includes(where.operator)) {
        if (Object.hasOwn(where, "value")) {
            throw new Error(`${label} collection view "${name}" operator "${where.operator}" does not take a value.`);
        }
    } else if (["in", "notIn"].includes(where.operator)) {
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

export function validateMappingEntry(entry, filePath) {
    const label = `mapping file "${filePath}"`;
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw new Error(`${label} must contain a mapping object.`);
    }

    validateCamelCaseKeys(entry, label);

    const renderFields = ["permalink", "layout", "collection", "datePrefixed", "listing", "pastListing", "dateSplit", "collectionViews", "tagListing", "folderListing", "sortBy", "sortOrder", "indexAsRoot"];

    if (typeof entry.source !== "string" || !entry.source.trim()) {
        throw new Error(`${label} must specify a non-empty source.`);
    }
    if (Object.hasOwn(entry, "passthroughCopy") && typeof entry.passthroughCopy !== "boolean") {
        throw new Error(`${label} passthroughCopy must be a boolean.`);
    }
    if (Object.hasOwn(entry, "indexAsRoot") && typeof entry.indexAsRoot !== "boolean") {
        throw new Error(`${label} indexAsRoot must be a boolean.`);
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
    for (const listingKey of ["listing", "pastListing"]) {
        const listing = entry[listingKey];
        if (!listing || typeof listing !== "object" || Array.isArray(listing)) continue;
        validateCamelCaseKeys(listing, `${label} ${listingKey}`);
        if (listing.pagination && typeof listing.pagination === "object" && !Array.isArray(listing.pagination)) {
            validateCamelCaseKeys(listing.pagination, `${label} ${listingKey} pagination`);
        }
    }

    if (entry.passthroughCopy === true) {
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
        throw new Error(`${label} destination is only valid when passthroughCopy is true.`);
    }

    if (Object.hasOwn(entry, "tagListing")) {
        const tagListing = entry.tagListing;
        if (!entry.collection) {
            throw new Error(`${label} tagListing requires a collection.`);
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
            throw new Error(`${label} tagListing must define non-empty path and layout values.`);
        }
        validateCamelCaseKeys(tagListing, `${label} tagListing`);

        if (Object.hasOwn(tagListing, "tags")) {
            const tags = tagListing.tags;
            if (!tags || typeof tags !== "object" || Array.isArray(tags)) {
                throw new Error(`${label} tagListing tags must be an object keyed by tag name.`);
            }

            for (const [name, metadata] of Object.entries(tags)) {
                if (!name.trim()) {
                    throw new Error(`${label} tagListing tag names must be non-empty.`);
                }
                if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
                    throw new Error(`${label} metadata for tag "${name}" must be an object.`);
                }
                validateCamelCaseKeys(metadata, `${label} metadata for tag "${name}"`);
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

    if (Object.hasOwn(entry, "folderListing")) {
        const folderListing = entry.folderListing;
        if (!entry.collection) {
            throw new Error(`${label} folderListing requires a collection.`);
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
            throw new Error(`${label} folderListing must define non-empty path and layout values.`);
        }
        validateCamelCaseKeys(folderListing, `${label} folderListing`);
        for (const [name, metadata] of Object.entries(folderListing.folders ?? {})) {
            if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
                throw new Error(`${label} metadata for folder "${name}" must be an object.`);
            }
            validateCamelCaseKeys(metadata, `${label} metadata for folder "${name}"`);
        }
    }

    if (Object.hasOwn(entry, "collectionViews")) {
        const views = entry.collectionViews;
        if (!entry.collection) {
            throw new Error(`${label} collectionViews requires a collection.`);
        }
        if (!views || typeof views !== "object" || Array.isArray(views)) {
            throw new Error(`${label} collectionViews must be an object keyed by view name.`);
        }

        const reservedCollectionNames = new Set();
        if (entry.tagListing) {
            reservedCollectionNames.add(`${entry.collection}Tags`);
        }
        if (entry.folderListing) {
            reservedCollectionNames.add(`${entry.collection}Folders`);
        }
        if (entry.dateSplit?.anteListing) {
            reservedCollectionNames.add(`${entry.collection}Ante`);
        }
        if (entry.dateSplit?.postListing) {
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

    if (Object.hasOwn(entry, "dateSplit")) {
        const dateSplit = entry.dateSplit;
        if (!entry.collection) {
            throw new Error(`${label} dateSplit requires a collection.`);
        }
        if (
            !dateSplit ||
            typeof dateSplit !== "object" ||
            Array.isArray(dateSplit) ||
            typeof dateSplit.key !== "string" ||
            !dateSplit.key.trim()
        ) {
            throw new Error(`${label} dateSplit must be an object with a non-empty key.`);
        }

        const validateSplitListing = (fieldName) => {
            if (!Object.hasOwn(dateSplit, fieldName)) return;
            validateViewListing(dateSplit[fieldName], `${label} dateSplit ${fieldName}`);
        };

        for (const key of Object.keys(dateSplit)) {
            if (!/^[a-z][a-zA-Z0-9]*$/.test(key)) {
                throw new Error(`${label} dateSplit setting "${key}" must use camelCase.`);
            }
        }

        validateSplitListing("anteListing");
        validateSplitListing("postListing");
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
