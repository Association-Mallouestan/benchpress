import { readFile } from "node:fs/promises";
import yaml from "js-yaml";

let mappingPromise;

function validateMapping(mapping) {
    if (!Array.isArray(mapping)) {
        throw new Error("mapping.yml must contain a list of mapping entries.");
    }

    const renderFields = ["permalink", "layout", "collection", "date-prefixed", "listing", "tag-listing", "sortBy", "index-as-root"];

    for (const [index, entry] of mapping.entries()) {
        const label = `mapping entry ${index + 1}`;
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
            throw new Error(`${label} must be an object.`);
        }
        if (typeof entry.source !== "string" || !entry.source.trim()) {
            throw new Error(`${label} must specify a non-empty source.`);
        }
        if (Object.hasOwn(entry, "passthrough-copy") && typeof entry["passthrough-copy"] !== "boolean") {
            throw new Error(`${label} passthrough-copy must be a boolean.`);
        }
        if (Object.hasOwn(entry, "index-as-root") && typeof entry["index-as-root"] !== "boolean") {
            throw new Error(`${label} index-as-root must be a boolean.`);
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
        }
    }

    return mapping;
}

export function loadMapping() {
    if (!mappingPromise) {
        mappingPromise = readFile(new URL("../../config/mapping.yml", import.meta.url), "utf8")
            .then((contents) => validateMapping(yaml.load(contents)))
            .catch((error) => {
                console.error("Failed to read, parse, or validate mapping.yml:", error);
                throw error;
            });
    }

    return mappingPromise;
}
