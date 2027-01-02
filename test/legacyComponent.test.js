import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { renderComponent } from "../src/_gen/renderComponent.js";

test("components accept the legacy from-data prop", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "benchpress-legacy-component-"));
    const componentsDir = path.join(directory, "components");
    try {
        await mkdir(componentsDir);
        await writeFile(path.join(componentsDir, "data-card.pug"), 'p= items.join(",")\n');

        assert.equal(
            renderComponent("data-card", { "from-data": "courses" }, {
                ctx: { courses: ["one", "two"] },
                themeComponentsDir: path.join(directory, "theme-components"),
                sharedComponentsDir: componentsDir,
            }).trim(),
            "<p>one,two</p>"
        );
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});
