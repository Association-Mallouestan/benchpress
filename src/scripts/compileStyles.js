import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as sass from "sass";

const projectRoot = fileURLToPath(new URL("../../", import.meta.url));
const componentsDirectory = path.join(projectRoot, "theme", "_includes", "components");
const stylesheetPath = path.join(projectRoot, "theme", "styles", "style.scss");
const outputPath = path.join(projectRoot, "theme", "assets", "css", "style.css");

async function findComponentStyles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const styles = [];

  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      styles.push(...await findComponentStyles(entryPath));
    } else if (/\.(sass|scss)$/.test(entry.name)) {
      styles.push(entryPath);
    }
  }

  return styles;
}

const componentStyles = (await findComponentStyles(componentsDirectory))
  .sort((left, right) => left.localeCompare(right));
const componentImports = componentStyles.map((filePath, index) => {
  const relativePath = path.relative(path.dirname(stylesheetPath), filePath)
    .replace(/\\/g, "/")
    .replace(/\.(sass|scss)$/, "");
  return `@use ${JSON.stringify(relativePath)} as component-${index};`;
});
const source = `${await readFile(stylesheetPath, "utf8")}\n${componentImports.join("\n")}\n`;

const result = sass.compileString(source, {
  url: pathToFileURL(stylesheetPath),
  style: "expanded",
  sourceMap: false,
});

await writeFile(outputPath, result.css, "utf8");
