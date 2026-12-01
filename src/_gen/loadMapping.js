import { readFile } from "node:fs/promises";
import yaml from "js-yaml";

let mappingPromise;

export function loadMapping() {
    if (!mappingPromise) {
        mappingPromise = readFile(new URL("../../config/mapping.yml", import.meta.url), "utf8")
            .then((contents) => yaml.load(contents))
            .catch((error) => {
                console.error("Failed to read or parse mapping.yml:", error);
                throw error;
            });
    }

    return mappingPromise;
}
