import { watch } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as sass from "sass";
import yaml from "js-yaml";

const main = yaml.load(
  await readFile("config/main.yml", "utf8")
);

const projectRoot = fileURLToPath(new URL("../../", import.meta.url));
const componentsDirectory = path.join(projectRoot, "theme", "_includes", "components");
const stylesheetPath = path.join(projectRoot, "theme", "styles", `style.${main?.styles?.["type"] ?? "scss"}`);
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

async function compileStyles() {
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
}

await compileStyles();

if (process.argv.includes("--watch")) {
  let compileTimer;
  let compileQueue = Promise.resolve();
  const watchedDirectories = [
    path.dirname(stylesheetPath),
    componentsDirectory,
  ];
  const watchers = [];

  for (const directory of watchedDirectories) {
    const watcher = watch(directory, { recursive: true }, (_eventType, filename) => {
      if (filename && !/\.(sass|scss)$/i.test(filename.toString())) return;

      clearTimeout(compileTimer);
      compileTimer = setTimeout(() => {
        compileQueue = compileQueue
          .then(compileStyles)
          .then(() => console.log("Styles recompiled."))
          .catch((error) => console.error("Failed to compile styles:", error));
      }, 100);
    });
    watchers.push(watcher);

    watcher.on("error", (error) => {
      console.error(`Failed to watch styles in ${directory}:`, error);
      process.exitCode = 1;
      for (const activeWatcher of watchers) {
        activeWatcher.close();
      }
    });
  }

  console.log("Watching Sass files for changes.");
}
