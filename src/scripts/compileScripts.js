import { existsSync, watch } from "node:fs";
import { mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import * as esbuild from "esbuild";
import { findComponentAssets } from "../_gen/componentAssets.js";
import { loadMainConfig, resolveThemeDir } from "../_gen/loadConfig.js";

const SCRIPT_EXTENSIONS = /\.(js|mjs)$/i;
const PROJECT_ROOT = process.cwd();
const SHARED_COMPONENTS_DIR = path.join(PROJECT_ROOT, "components");
const OUTPUT_DIR = path.join(PROJECT_ROOT, "_site", "assets", "theme", "js");

function getThemePaths(themeDir = "theme") {
  const themeJsDir = path.join(PROJECT_ROOT, themeDir, "assets", "js");
  const themeComponentsDir = path.join(PROJECT_ROOT, themeDir, "_includes", "components");
  return {
    themeJsDir,
    themeComponentsDir,
    sourceDirs: [themeJsDir, themeComponentsDir, SHARED_COMPONENTS_DIR],
  };
}

async function findScripts(directory) {
  if (!existsSync(directory)) return [];

  const entries = await readdir(directory, { withFileTypes: true });
  const scripts = [];

  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      scripts.push(...(await findScripts(entryPath)));
    } else if (SCRIPT_EXTENSIONS.test(entry.name)) {
      scripts.push(entryPath);
    }
  }

  return scripts;
}

export function classifyScript(filePath) {
  const baseName = path.basename(filePath);
  const stem = baseName.replace(SCRIPT_EXTENSIONS, "");
  const lastDot = stem.lastIndexOf(".");

  if (lastDot === -1) {
    return { type: "bundle", name: "main" };
  }

  const name = stem.slice(0, lastDot);
  const tag = stem.slice(lastDot + 1);

  if (!name || !tag) {
    throw new Error(
      `Invalid script filename "${baseName}". Expected "<name>.js", "<name>.<bundle>.js", or "<name>.chunk.js".`
    );
  }

  if (tag === "chunk") {
    return { type: "chunk", name };
  }

  return { type: "bundle", name: tag };
}

export function groupScripts(scriptPaths) {
  const sorted = [...scriptPaths].sort((left, right) => left.localeCompare(right));
  const groups = new Map();

  for (const filePath of sorted) {
    const { type, name } = classifyScript(filePath);
    const existing = groups.get(name);

    if (existing) {
      if (existing.type === "chunk" || type === "chunk") {
        throw new Error(
          `Output name collision for "${name}.js": "${filePath}" conflicts with "${existing.files[0]}".`
        );
      }
      existing.files.push(filePath);
    } else {
      groups.set(name, { type, name, files: [filePath] });
    }
  }

  return groups;
}

async function compileScripts({ sourceDirs = null, themeDir = "theme", outputDir = OUTPUT_DIR, isWatch = false } = {}) {
  const { themeJsDir, themeComponentsDir } = getThemePaths(themeDir);
  const allScripts = [];
  if (sourceDirs) {
    for (const dir of sourceDirs) {
      allScripts.push(...(await findScripts(dir)));
    }
  } else {
    allScripts.push(...(await findScripts(themeJsDir)));
    allScripts.push(
      ...(await findComponentAssets(themeComponentsDir, SHARED_COMPONENTS_DIR, SCRIPT_EXTENSIONS))
    );
  }

  if (allScripts.length === 0) {
    console.debug("No scripts found to bundle.");
    return;
  }

  const groups = groupScripts(allScripts);
  await mkdir(outputDir, { recursive: true });

  const buildPromises = [];
  for (const [bundleName, group] of groups) {
    const outfile = path.join(outputDir, `${bundleName}.js`);
    const commonOptions = {
      bundle: true,
      format: "iife",
      minify: true,
      sourcemap: isWatch ? "linked" : false,
      target: "es2020",
      outfile,
      logLevel: "silent",
    };

    if (group.type === "chunk") {
      buildPromises.push(
        esbuild.build({
          ...commonOptions,
          entryPoints: [group.files[0]],
        })
      );
    } else {
      const importLines = group.files
        .map((filePath) => {
          const relPath = path.relative(PROJECT_ROOT, filePath).replace(/\\/g, "/");
          const specifier = relPath.startsWith(".") ? relPath : `./${relPath}`;
          return `import ${JSON.stringify(specifier)};`;
        })
        .join("\n");

      buildPromises.push(
        esbuild.build({
          ...commonOptions,
          stdin: {
            contents: importLines,
            resolveDir: PROJECT_ROOT,
            loader: "js",
          },
        })
      );
    }
  }

  await Promise.all(buildPromises);
  const summary = [...groups.entries()]
    .map(([name, group]) => `${name}.js (${group.type === "chunk" ? "chunk" : `${group.files.length} files`})`)
    .join(", ");
  console.log(`Scripts compiled: ${summary}`);
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  const isWatch = process.argv.includes("--watch");
  const main = await loadMainConfig();
  const themeDir = resolveThemeDir(main);
  const { sourceDirs } = getThemePaths(themeDir);
  await compileScripts({ themeDir, isWatch });

  if (isWatch) {
    let compileTimer;
    let compileQueue = Promise.resolve();
    const watchers = [];

    for (const directory of sourceDirs) {
      if (!existsSync(directory)) continue;

      const watcher = watch(directory, { recursive: true }, (_eventType, filename) => {
        if (filename && !SCRIPT_EXTENSIONS.test(filename.toString())) return;

        clearTimeout(compileTimer);
        compileTimer = setTimeout(() => {
          compileQueue = compileQueue
            .then(() => compileScripts({ themeDir, isWatch: true }))
            .catch((error) => console.error("Failed to compile scripts:", error));
        }, 100);
      });
      watchers.push(watcher);

      watcher.on("error", (error) => {
        console.error(`Failed to watch scripts in ${directory}:`, error);
        process.exitCode = 1;
        for (const activeWatcher of watchers) {
          activeWatcher.close();
        }
      });
    }

    console.log("Watching JS files for changes.");
  }
}

export { compileScripts };
