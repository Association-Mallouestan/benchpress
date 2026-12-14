import fs from "node:fs/promises";
import path from "node:path";

export default function setupRobots(eleventyConfig, { main, site } = {}) {
    console.debug(`> Managing robot txt file`)
    const safeMain = main && typeof main === "object" ? main : {};

    // If `main.robots` is a string path (and not an object), passthrough-copy it directly
    if (typeof safeMain.robots === "string" && safeMain.robots.trim() !== "") {
        console.debug(`  * Taking into account settings and copying from: ${safeMain.robots.trim()}`);
        eleventyConfig.addPassthroughCopy({ [safeMain.robots.trim()]: "/robots.txt" });
        return;
    } else if (Boolean(safeMain.robots)) {
        console.debug(`  * Config is opting for generating robot txt. Let's get to it.`)
        eleventyConfig.on("eleventy.after", async (eleventyEventData) => {
            const { directories, results = [] } = eleventyEventData || {};
            const currentMain = main && typeof main === "object" ? main : safeMain;

            const hasRobotsObject =
                Boolean(currentMain.robots) && typeof currentMain.robots === "object";

            const robotsConfig = hasRobotsObject
                ? currentMain.robots
                : buildDefaultRobotsFromEleventy({
                    main: currentMain,
                    site,
                    directories,
                    results,
                });

            if (!hasRobotsObject && main && typeof main === "object") {
                main.robots = robotsConfig;
            }

            const content = formatRobotsTxt(robotsConfig);
            const outputDir = directories?.output || "_site";
            await fs.mkdir(outputDir, { recursive: true });
            await fs.writeFile(path.join(outputDir, "robots.txt"), content, "utf8");
        });
    } else {
        console.debug(`  * No robots txt configuration found. Disapointed robots are to be expected`);
    }

}

function buildDefaultRobotsFromEleventy({ main, site, directories, results }) {
    const baseUrl = (
        main?.siteUrl ||
        main?.url ||
        site?.url ||
        ""
    ).replace(/\/+$/, "");

    const basePath = (site?.basePath || "").replace(/^\/?|\/+$/g, "");
    const fullOrigin = baseUrl ? (basePath ? `${baseUrl}/${basePath}` : baseUrl) : "";

    const noindexUrls = new Set();
    for (const item of results) {
        if (!item?.url || !item?.content) continue;
        if (/<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(item.content)) {
            noindexUrls.add(item.url);
        }
    }

    const extraDisallow = Array.isArray(main?.robotsDisallow) ? main.robotsDisallow : [];
    const disallow = [...new Set([...extraDisallow, ...noindexUrls])];

    const hasBuiltSitemap = results.some(
        (item) => item?.url === "/sitemap.xml" || item?.outputPath?.endsWith(`${path.sep}sitemap.xml`)
    );
    const sitemap =
        main?.sitemap || (hasBuiltSitemap && fullOrigin ? `${fullOrigin}/sitemap.xml` : null);

    return {
        userAgent: "*",
        allow: "/",
        disallow,
        sitemap,
        _meta: {
            generatedFromEleventy: true,
            inputDir: directories?.input || null,
            outputDir: directories?.output || null,
        },
    };
}

function formatRobotsTxt(robots) {
    if (typeof robots === "string") {
        return robots.trimEnd() + "\n";
    }

    const lines = [];
    const rules = Array.isArray(robots.rules)
        ? robots.rules
        : [
            {
                userAgent: robots.userAgent || "*",
                allow: robots.allow,
                disallow: robots.disallow,
                crawlDelay: robots.crawlDelay,
            },
        ];

    for (const rule of rules) {
        const agents = Array.isArray(rule.userAgent) ? rule.userAgent : [rule.userAgent || "*"];
        for (const agent of agents) {
            lines.push(`User-agent: ${agent}`);
        }

        for (const p of toArray(rule.allow)) {
            lines.push(`Allow: ${p}`);
        }

        for (const p of toArray(rule.disallow)) {
            lines.push(`Disallow: ${p}`);
        }

        if (rule.crawlDelay !== undefined && rule.crawlDelay !== null) {
            lines.push(`Crawl-delay: ${rule.crawlDelay}`);
        }

        lines.push("");
    }

    for (const sitemap of toArray(robots.sitemap)) {
        lines.push(`Sitemap: ${sitemap}`);
    }

    return lines.join("\n").trimEnd() + "\n";
}

function toArray(value) {
    if (!value) return [];
    return Array.isArray(value) ? value : [value];
}