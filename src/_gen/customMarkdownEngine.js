import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import pug from "pug";
import yaml from "js-yaml";
import footnote from "markdown-it-footnote";
import { readFile } from "node:fs/promises";

const componentsDirectory = fileURLToPath(new URL("../../theme/_includes/components/", import.meta.url));

function footnoteBodyId(token) {
    return `footnote-body-${Number(token.meta.id) + 1}`;
}

function footnoteReferenceId(token) {
    return `footnote-ref-${Number(token.meta.id) + 1}-${Number(token.meta.subId) + 1}`;
}

export default async function(eleventyConfig) {

    const main = yaml.load(await readFile("config/main.yml", "utf8"));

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
                ...locals,
                main,
                eleventyConfig
            });
        };
    });
}