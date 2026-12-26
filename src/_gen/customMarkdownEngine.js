import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import pug from "pug";
import yaml from "js-yaml";
import footnote from "markdown-it-footnote";
import { readFile } from "node:fs/promises";
import Helpers from "./helpers.js";

const componentsDirectory = fileURLToPath(new URL("../../theme/_includes/components/", import.meta.url));

export default async function(eleventyConfig, main) {
    
    eleventyConfig.amendLibrary('md', md => {
        md.use(footnote);

        const defaultFenceRenderer = md.renderer.rules.fence;

        md.renderer.rules.fence = (tokens, idx, options, env, self) => {
            const token = tokens[idx];
            if (token.info.trim() !== "component") {
                return defaultFenceRenderer(tokens, idx, options, env, self);
            }


            const data = yaml.load(token.content);
            if (!data || typeof data !== "object" || Array.isArray(data)) {
                throw new Error("A component code block must contain a YAML mapping with a name field.");
            }

            const { name: componentName, ...locals } = data;
            if (typeof componentName !== "string" || !/^[\w-]+$/.test(componentName)) {
                throw new Error("A component code block must specify a valid name, such as `name: card`.");
            }

            const componentDirectory = path.join(componentsDirectory, componentName);
            const pugFiles = readdirSync(componentDirectory, { withFileTypes: true })
                .filter((entry) => entry.isFile() && entry.name.endsWith(".pug"))
                .map((entry) => entry.name);
            if (pugFiles.length !== 1) {
                throw new Error(
                    `Component "${componentName}" must contain exactly one .pug file; found ${pugFiles.length}.`
                );
            }

            return pug.renderFile(path.join(componentDirectory, pugFiles[0]), {
                collections: env?.collections ?? {},
                data: env?.data ?? eleventyConfig.globalData?.data,
                ...locals,
                main,
                md,
                eleventyConfig,
                ...eleventyConfig.globalData,
            });
        };
    });
}