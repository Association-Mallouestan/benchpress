import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import yaml from "js-yaml";
import { collectionViewCollectionName } from "./collectionViews.js";
import { groupByCollectionName } from "./grouping.js";
import { normalizeLegacyGrouping, normalizeLegacyOptionKeys } from "./legacyConfig.js";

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

function validateGroupByEntry(key, group, label) {
    if (
        !group ||
        typeof group !== "object" ||
        Array.isArray(group) ||
        typeof group.path !== "string" ||
        !group.path.trim() ||
        typeof group.layout !== "string" ||
        !group.layout.trim()
    ) {
        throw new Error(`${label} groupBy "${key}" must define non-empty path and layout values.`);
    }

    if (Object.hasOwn(group, "sortBy") && (typeof group.sortBy !== "string" || !group.sortBy.trim())) {
        throw new Error(`${label} groupBy "${key}" sortBy must be a non-empty field name.`);
    }
    if (Object.hasOwn(group, "sortOrder") && !["asc", "desc"].includes(group.sortOrder)) {
        throw new Error(`${label} groupBy "${key}" sortOrder must be "asc" or "desc".`);
    }

    if (Object.hasOwn(group, "metadata")) {
        const metadataMap = group.metadata;
        if (!metadataMap || typeof metadataMap !== "object" || Array.isArray(metadataMap)) {
            throw new Error(`${label} groupBy "${key}" metadata must be an object keyed by group value.`);
        }

        for (const [name, metadata] of Object.entries(metadataMap)) {
            if (!name.trim()) {
                throw new Error(`${label} groupBy "${key}" metadata names must be non-empty.`);
            }
            if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
                throw new Error(`${label} metadata for "${key}" value "${name}" must be an object.`);
            }
            if (Object.hasOwn(metadata, "description") && typeof metadata.description !== "string") {
                throw new Error(`${label} description for "${key}" value "${name}" must be a string.`);
            }
            if (Object.hasOwn(metadata, "title") && typeof metadata.title !== "string") {
                throw new Error(`${label} title for "${key}" value "${name}" must be a string.`);
            }
            if (
                Object.hasOwn(metadata, "hue") &&
                (typeof metadata.hue !== "number" || !Number.isFinite(metadata.hue) || metadata.hue < 0 || metadata.hue > 360)
            ) {
                throw new Error(`${label} hue for "${key}" value "${name}" must be a number from 0 to 360.`);
            }
        }
    }
}

export function validateMappingEntry(entry, filePath) {
    const label = `mapping file "${filePath}"`;
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw new Error(`${label} must contain a mapping object.`);
    }

    const renderFields = ["permalink", "layout", "collection", "datePrefixed", "listing", "pastListing", "dateSplit", "collectionViews", "groupBy", "tagListing", "folderListing", "sortBy", "sortOrder", "indexAsRoot"];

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
    if (!entry.collection) {
        const collectionField = ["listing", "pastListing", "sortBy", "sortOrder"]
            .find((field) => Object.hasOwn(entry, field));
        if (collectionField) {
            throw new Error(`${label} ${collectionField} requires a collection.`);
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

    if (Object.hasOwn(entry, "groupBy")) {
        const groupBy = entry.groupBy;
        if (!entry.collection) {
            throw new Error(`${label} groupBy requires a collection.`);
        }
        if (!groupBy || typeof groupBy !== "object" || Array.isArray(groupBy)) {
            throw new Error(`${label} groupBy must be an object keyed by front matter field name.`);
        }
        for (const [key, group] of Object.entries(groupBy)) {
            validateGroupByEntry(key, group, label);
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
        for (const key of Object.keys(entry.groupBy ?? {})) {
            reservedCollectionNames.add(groupByCollectionName(entry.collection, key));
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

        validateSplitListing("anteListing");
        validateSplitListing("postListing");
    }

    return entry;
}

export function loadMapping() {
    if (!mappingPromise) {
        const mappingsDirectory = path.resolve("config/mappings");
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
                    const contents = await readFile(path.join(mappingsDirectory, fileName), "utf8");
                    const mapping = normalizeLegacyGrouping(
                        normalizeLegacyOptionKeys(yaml.load(contents))
                    );
                    return validateMappingEntry(mapping, filePath);
                }));
            })
            .catch((error) => {
                console.error("Failed to read, parse, or validate config/mappings/*.yml:", error);
                throw error;
            });
    }

    return mappingPromise;
}
