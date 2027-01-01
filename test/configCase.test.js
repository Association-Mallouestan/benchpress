import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { loadMainConfig, loadVirtualResources } from "../src/_gen/loadConfig.js";
import { validateMappingEntry } from "../src/_gen/loadMapping.js";

test("mapping settings require camelCase, including view names", () => {
    assert.throws(
        () => validateMappingEntry({ source: "events", "tag-listing": {} }, "mapping.yml"),
        /tag-listing.*must use camelCase/
    );
    assert.throws(
        () => validateMappingEntry({
            source: "events",
            collection: "events",
            dateSplit: {
                key: "date",
                "ante-listing": {},
            },
        }, "mapping.yml"),
        /ante-listing.*must use camelCase/
    );
    assert.throws(
        () => validateMappingEntry({
            source: "events",
            collection: "events",
            collectionViews: {
                "new-arrivals": {
                    where: { field: "date", operator: "gte", value: "today" },
                },
            },
        }, "mapping.yml"),
        /names must be lower camelCase/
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

test("main settings require camelCase but virtual resource data preserves its fields", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "benchpress-config-case-"));
    const mainPath = path.join(directory, "main.yml");
    const virtualPath = path.join(directory, "virtual.yml");
    try {
        await writeFile(mainPath, "date-timezone: Europe/Paris\n");
        await assert.rejects(loadMainConfig(mainPath), /date-timezone.*must use camelCase/);
        await writeFile(mainPath, "date_timezone: Europe/Paris\n");
        await assert.rejects(loadMainConfig(mainPath), /date_timezone.*must use camelCase/);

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
