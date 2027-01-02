import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rename, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = path.join(projectRoot, "test/fixtures/smoke-site");

function runNodeScript(label, scriptPath, args, cwd) {
    const result = spawnSync(process.execPath, [scriptPath, ...args], {
        cwd,
        encoding: "utf8",
        maxBuffer: 1024 * 1024,
        timeout: 90_000,
    });
    assert.equal(
        result.status,
        0,
        `${label} failed.\n${result.stdout || ""}\n${result.stderr || ""}\n${result.error || ""}`
    );
    return `${result.stdout || ""}\n${result.stderr || ""}`;
}

test("full site build renders pages, collections, passthrough assets, styles, and scripts", { timeout: 120_000 }, async () => {
    const tempRoot = await mkdtemp(path.join(os.tmpdir(), "benchpress-full-build-"));
    const siteRoot = path.join(tempRoot, "site");

    try {
        await cp(fixturePath, siteRoot, { recursive: true });
        const fixtureScript = path.join(siteRoot, "theme/assets/js/main.js.fixture");
        await rename(fixtureScript, path.join(path.dirname(fixtureScript), "main.js"));

        const eleventyLog = runNodeScript(
            "Eleventy",
            path.join(projectRoot, "node_modules/@11ty/eleventy/cmd.cjs"),
            ["--config", path.join(projectRoot, "eleventy.config.js")],
            siteRoot
        );
        runNodeScript("Styles", path.join(projectRoot, "src/scripts/compileStyles.js"), [], siteRoot);
        runNodeScript("Scripts", path.join(projectRoot, "src/scripts/compileScripts.js"), [], siteRoot);

        const outputDirectory = path.join(siteRoot, "_site");
        const aboutPage = await readFile(path.join(outputDirectory, "about/index.html"), "utf8");
        const articlePage = await readFile(path.join(outputDirectory, "articles/first/index.html"), "utf8");
        const articleListing = await readFile(path.join(outputDirectory, "articles/index.html"), "utf8");
        const tagArchive = await readFile(path.join(outputDirectory, "tags/smoke-test/index.html"), "utf8");
        const sitemap = await readFile(path.join(outputDirectory, "sitemap.xml"), "utf8");
        const robots = await readFile(path.join(outputDirectory, "robots.txt"), "utf8");
        const css = await readFile(path.join(outputDirectory, "assets/theme/css/style.css"), "utf8");
        const js = await readFile(path.join(outputDirectory, "assets/theme/js/main.js"), "utf8");
        const copiedSvg = await readFile(path.join(outputDirectory, "assets/images/mark.svg"), "utf8");

        assert.match(aboutPage, /About the fixture/);
        assert.match(aboutPage, /data-smoke="full-build-fixture"/);
        assert.match(articlePage, /First guide/);
        assert.match(articleListing, /First guide/);
        assert.match(tagArchive, /smoke-test/);
        assert.match(sitemap, /https:\/\/smoke\.example\.test\/about\//);
        assert.match(sitemap, /https:\/\/smoke\.example\.test\/tags\/smoke-test\//);
        assert.match(robots, /Sitemap: https:\/\/smoke\.example\.test\/sitemap\.xml/);
        assert.match(css, /#123456/);
        assert.match(js, /dataset\.smoke/);
        assert.match(copiedSvg, /<svg/);
        assert.match(eleventyLog, /Processing page-only rendering mapping for pages/);
    } finally {
        await rm(tempRoot, { recursive: true, force: true });
    }
});
