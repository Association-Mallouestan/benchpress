import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { loadMainConfig, loadVirtualResources } from "../src/_gen/loadConfig.js";
import { validateMappingEntry } from "../src/_gen/loadMapping.js";
import { normalizeLegacyOptionKeys } from "../src/_gen/legacyConfig.js";
import { collectionViewCollectionName } from "../src/_gen/collectionViews.js";

test("mapping settings accept legacy names while retaining basic validation", () => {
    const mapping = normalizeLegacyOptionKeys({
        source: "events",
        collection: "events",
        "collection-views": {
            "new-arrivals": {
                where: { field: "date", operator: "gte", value: "today" },
            },
        },
    });
    assert.doesNotThrow(() => validateMappingEntry(mapping, "mapping.yml"));
    assert.equal(
        collectionViewCollectionName("events", Object.keys(mapping.collectionViews)[0]),
        "eventsNewArrivals"
    );

    assert.throws(
        () => validateMappingEntry({
            source: "events",
            collection: "events",
            collectionViews: {
                upcoming: {
                    where: { field: "date", operator: "not-in", value: [] },
                },
            },
        }, "mapping.yml"),
        /supported operator/
    );

    assert.doesNotThrow(() => validateMappingEntry({
        source: "events",
        collection: "events",
        collectionViews: {
            newArrivals: {
                where: { field: "date", operator: "gte", value: "today" },
            },
        },
    }, "mapping.yml"));
});

test("main settings accept legacy names and virtual resource data preserves its fields", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "benchpress-config-case-"));
    const mainPath = path.join(directory, "main.yml");
    const virtualPath = path.join(directory, "virtual.yml");
    try {
        await writeFile(mainPath, "date-timezone: Europe/Paris\n");
        assert.equal((await loadMainConfig(mainPath)).dateTimezone, "Europe/Paris");

        await writeFile(mainPath, "dateTimezone: Europe/Paris\n");
        assert.equal((await loadMainConfig(mainPath)).dateTimezone, "Europe/Paris");

        await writeFile(virtualPath, [
            "- external-url: https://example.com/",
            "  cover-picture: /assets/cover.svg",
            "  collection: articles",
        ].join("\n"));
        assert.deepEqual(await loadVirtualResources(virtualPath), [{
            "external-url": "https://example.com/",
            externalUrl: "https://example.com/",
            "cover-picture": "/assets/cover.svg",
            collection: "articles",
        }]);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});
