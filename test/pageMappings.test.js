import assert from "node:assert/strict";
import test from "node:test";
import computeData, { computePermalink } from "../src/_gen/computeData.js";
import { validateMappingEntry } from "../src/_gen/loadMapping.js";
import manageRenderingMappings from "../src/_gen/manageRenderingMapping.js";

test("page-only rendering mappings provide layout and permalink without registering collections", () => {
    const mapping = {
        source: "pages",
        layout: "page",
        permalink: "/:slug",
    };
    assert.doesNotThrow(() => validateMappingEntry(mapping, "pages.yml"));

    const pageData = {
        page: {
            inputPath: "./content/pages/index.md",
            fileSlug: "index",
        },
    };
    assert.equal(computeData([mapping]).layout(pageData), "layouts/page.pug");
    assert.equal(computePermalink([mapping], pageData), "/");
    assert.equal(
        computePermalink([mapping], {
            page: {
                inputPath: "./content/pages/about.md",
                fileSlug: "about",
            },
        }),
        "/about/"
    );
    assert.equal(computeData([{ source: "pages" }]).layout(pageData), undefined);
    assert.equal(
        computeData([{ source: "pages" }]).layout({ ...pageData, layout: "custom" }),
        "custom"
    );

    const collections = [];
    const templates = [];
    manageRenderingMappings({
        addCollection: (name) => collections.push(name),
        addTemplate: (name) => templates.push(name),
    }, [mapping]);
    assert.deepEqual(collections, []);
    assert.deepEqual(templates, []);
});

test("collection-only options are rejected on page-only mappings", () => {
    assert.throws(
        () => validateMappingEntry({
            source: "pages",
            listing: { path: "pages", layout: "page-list" },
        }, "pages.yml"),
        /listing requires a collection/
    );
});
