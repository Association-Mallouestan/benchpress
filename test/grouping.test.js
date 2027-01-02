import assert from "node:assert/strict";
import test from "node:test";
import {
    buildGroupPages,
    getGroupConfigs,
    getGroupValues,
    groupByCollectionName,
    groupSlug,
    groupUrl,
} from "../src/_gen/grouping.js";
import { validateMappingEntry } from "../src/_gen/loadMapping.js";

test("groupBy collection names and slugs are normalized consistently", () => {
    assert.equal(groupByCollectionName("articles", "tags"), "articlesTags");
    assert.equal(groupByCollectionName("articles", "folders"), "articlesFolders");
    assert.equal(groupByCollectionName("articles", "authors"), "articlesAuthors");
    assert.equal(groupSlug("Économie partagée"), "economie-partagee");
    assert.equal(groupUrl("Économie partagée", "/r/tags/"), "/r/tags/economie-partagee/");
});

test("getGroupValues supports arrays and scalar strings and strips collection name for tags", () => {
    assert.deepEqual(
        getGroupValues({ tags: ["community", "articles", " community "] }, "tags", "articles"),
        ["community"]
    );
    assert.deepEqual(
        getGroupValues({ author: "Alice" }, "author"),
        ["Alice"]
    );
    assert.deepEqual(getGroupValues({}, "folders"), []);
    assert.throws(() => getGroupValues({ tags: 123 }, "tags"), /string or a list of strings/);
});

test("getGroupConfigs defaults sortBy to date (desc) and inherits or overrides mapping sort", () => {
    const [defaulted] = getGroupConfigs({
        collection: "articles",
        groupBy: {
            tags: { path: "t", layout: "tag-list" },
        },
    });
    assert.equal(defaulted.sortBy, "date");
    assert.equal(defaulted.sortOrder, "desc");

    const [inherited, overridden] = getGroupConfigs({
        collection: "events",
        sortBy: "startDate",
        sortOrder: "asc",
        groupBy: {
            tags: { path: "t", layout: "tag-list" },
            folders: { path: "f", layout: "folder-list", sortBy: "order" },
        },
    });
    assert.equal(inherited.sortBy, "startDate");
    assert.equal(inherited.sortOrder, "asc");
    assert.equal(overridden.sortBy, "order");
    assert.equal(overridden.sortOrder, "asc");
});

test("buildGroupPages groups, attaches metadata, detects slug collisions, and sorts numerically or by date", () => {
    const items = [
        { inputPath: "./content/articles/a.md", data: { date: "2026-01-01", order: 10, folders: ["intro"], author: "Alice" } },
        { inputPath: "./content/articles/b.md", data: { date: "2026-06-01", order: 2, folders: ["intro"], author: "Alice" } },
        { inputPath: "./content/articles/c.md", data: { date: "2026-03-01", order: 1, folders: ["intro"], author: "Bob" } },
    ];

    const byDate = buildGroupPages(items, {
        key: "folders",
        path: "f",
        sortBy: "date",
        sortOrder: "desc",
        metadata: { intro: { title: "Intro" } },
    });
    assert.equal(byDate.length, 1);
    assert.equal(byDate[0].metadata.title, "Intro");
    assert.deepEqual(byDate[0].items.map((item) => item.inputPath), [
        "./content/articles/b.md",
        "./content/articles/c.md",
        "./content/articles/a.md",
    ]);

    const byOrder = buildGroupPages(items, {
        key: "folders",
        path: "f",
        sortBy: "order",
        sortOrder: "asc",
    });
    assert.deepEqual(byOrder[0].items.map((item) => item.data.order), [1, 2, 10]);

    const byAuthor = buildGroupPages(items, {
        key: "author",
        path: "a",
        sortBy: "date",
        sortOrder: "asc",
    });
    assert.deepEqual(byAuthor.map((g) => g.name), ["Alice", "Bob"]);
    assert.deepEqual(byAuthor[0].items.map((item) => item.inputPath), [
        "./content/articles/a.md",
        "./content/articles/b.md",
    ]);

    assert.throws(
        () => buildGroupPages(
            [
                { inputPath: "./content/articles/1.md", data: { tags: ["Café"] } },
                { inputPath: "./content/articles/2.md", data: { tags: ["cafe"] } },
            ],
            { key: "tags", path: "t" }
        ),
        /same URL slug/
    );
});

test("validateMappingEntry accepts groupBy, rejects legacy keys, and detects view conflicts", () => {
    assert.doesNotThrow(() => validateMappingEntry({
        source: "articles",
        collection: "articles",
        groupBy: {
            tags: {
                path: "t",
                layout: "tag-list",
                sortOrder: "asc",
                metadata: {
                    guide: { title: "Guide", description: "Guides", hue: 160 },
                },
            },
        },
    }, "articles.yml"));

    assert.throws(
        () => validateMappingEntry({ source: "articles", collection: "articles", tagListing: {} }, "articles.yml"),
        /replaced by "groupBy"/
    );
    assert.throws(
        () => validateMappingEntry({ source: "articles", collection: "articles", folderListing: {} }, "articles.yml"),
        /replaced by "groupBy"/
    );
    assert.throws(
        () => validateMappingEntry({
            source: "articles",
            collection: "articles",
            groupBy: { tags: { path: "t", layout: "tag-list" } },
            collectionViews: { tags: { where: { field: "featured", operator: "eq", value: true } } },
        }, "articles.yml"),
        /conflicts with another derived collection/
    );
});
