import { spawn } from "node:child_process";
import { existsSync, watch } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as esbuild from "esbuild";
import * as sass from "sass";
import { findComponentAssets } from "../_gen/componentAssets.js";
import { loadMainConfig, resolveThemeDir } from "../_gen/loadConfig.js";

const PROJECT_ROOT = process.cwd();
const SHARED_COMPONENTS_DIR = path.join(PROJECT_ROOT, "components");
const OUTPUT_DIR = path.join(PROJECT_ROOT, "_site", "assets", "theme", "css");

function getThemePaths(themeDir = "theme") {
  return {
    themeDir,
    themeComponentsDir: path.join(PROJECT_ROOT, themeDir, "_includes", "components"),
    stylesDir: path.join(PROJECT_ROOT, themeDir, "styles"),
  };
}

export function normalizePipelineOutput(output, outputDir = OUTPUT_DIR) {
  if (typeof output !== "string" || !output.trim()) {
    throw new Error("Style pipeline must define a non-empty output path.");
  }

  const normalized = output.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    path.isAbsolute(output) ||
    !normalized ||
    normalized.split("/").some((part) => part === "." || part === "..")
  ) {
    throw new Error(
      `Style pipeline output "${output}" must be a relative path inside _site/assets/theme/css/.`
    );
  }

  return path.join(outputDir, normalized);
}

export function validatePipelines(rawPipelines, { projectRoot = PROJECT_ROOT, outputDir = OUTPUT_DIR, themeDir = "theme" } = {}) {
  if (rawPipelines === undefined || rawPipelines === null) return [];
  if (!Array.isArray(rawPipelines)) {
    throw new Error("config/main.yml styles.pipelines must be a list.");
  }

  return rawPipelines.map((pipeline, index) => {
    const label = `style pipeline ${index + 1}`;
    if (!pipeline || typeof pipeline !== "object" || Array.isArray(pipeline)) {
      throw new Error(`${label} must be an object.`);
    }
    if (typeof pipeline.name !== "string" || !pipeline.name.trim()) {
      throw new Error(`${label} must define a non-empty name.`);
    }
    if (typeof pipeline.build !== "string" || !pipeline.build.trim()) {
      throw new Error(`${label} ("${pipeline.name}") must define a non-empty build command.`);
    }
    if (pipeline.watch !== undefined && (typeof pipeline.watch !== "string" || !pipeline.watch.trim())) {
      throw new Error(`${label} ("${pipeline.name}") watch command must be a non-empty string when provided.`);
    }
    if (pipeline.input !== undefined && (typeof pipeline.input !== "string" || !pipeline.input.trim())) {
      throw new Error(`${label} ("${pipeline.name}") input must be a non-empty string when provided.`);
    }

    const outputPath = normalizePipelineOutput(pipeline.output, outputDir);
    const resolvedInput = pipeline.input ? pipeline.input.replaceAll("{theme}", themeDir) : null;
    const inputPath = resolvedInput ? path.resolve(projectRoot, resolvedInput) : null;

    return {
      name: pipeline.name.trim(),
      inputPath,
      outputPath,
      build: pipeline.build,
      watch: pipeline.watch ?? null,
    };
  });
}

function interpolateCommand(command, { inputPath, outputPath }) {
  let result = command.replaceAll("{output}", JSON.stringify(outputPath));
  if (inputPath) {
    result = result.replaceAll("{input}", JSON.stringify(inputPath));
  }
  return result;
}

function buildPipelineEnv(projectRoot = PROJECT_ROOT, themeDir = "theme") {
  const binDirs = [
    path.join(projectRoot, themeDir, "node_modules", ".bin"),
    path.join(projectRoot, "theme", "node_modules", ".bin"),
    path.join(projectRoot, "node_modules", ".bin"),
  ].filter((dir) => existsSync(dir));

  if (binDirs.length === 0) return process.env;

  return {
    ...process.env,
    PATH: [...binDirs, process.env.PATH || ""].filter(Boolean).join(path.delimiter),
  };
}

function runPipelineCommand(name, command, themeDir = "theme") {
  return new Promise((resolve, reject) => {
    const child = spawn(command, {
      shell: true,
      stdio: "inherit",
      env: buildPipelineEnv(PROJECT_ROOT, themeDir),
    });
    child.on("error", (error) => {
      reject(new Error(`Style pipeline "${name}" failed to start: ${error.message}`, { cause: error }));
    });
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`Style pipeline "${name}" exited with code ${code}.`));
      }
    });
  });
}

async function compileSass(stylesheetPath, outputPath, themeComponentsDir = path.join(PROJECT_ROOT, "theme", "_includes", "components")) {
  if (!existsSync(stylesheetPath)) {
    return false;
  }

  const componentStyles = await findComponentAssets(
    themeComponentsDir,
    SHARED_COMPONENTS_DIR,
    /\.(sass|scss)$/i
  );
  const componentImports = componentStyles.map((filePath, index) => {
    const relativePath = path
      .relative(path.dirname(stylesheetPath), filePath)
      .replace(/\\/g, "/")
      .replace(/\.(sass|scss)$/i, "");
    return `@use ${JSON.stringify(relativePath)} as component-${index};`;
  });
  const baseEntryName = path.basename(stylesheetPath).replace(/\.(sass|scss)$/i, "");
  const source = `@use ${JSON.stringify(`./${baseEntryName}`)};\n${componentImports.join("\n")}\n`;

  const result = sass.compileString(source, {
    url: pathToFileURL(path.join(path.dirname(stylesheetPath), "__benchpress_entry.scss")),
    style: "expanded",
    sourceMap: false,
  });

  const minified = await esbuild.transform(result.css, {
    loader: "css",
    minify: true,
  });

  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, minified.code, "utf8");
  return true;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  const isWatch = process.argv.includes("--watch");
  const main = await loadMainConfig();
  const themeDir = resolveThemeDir(main);
  const { themeComponentsDir, stylesDir } = getThemePaths(themeDir);
  const styleType = main?.styles?.type ?? "scss";
  const stylesheetPath = path.join(stylesDir, `style.${styleType}`);
  const sassOutputPath = path.join(OUTPUT_DIR, "style.css");
  const pipelines = validatePipelines(main?.styles?.pipelines, { themeDir });

  await mkdir(OUTPUT_DIR, { recursive: true });

  const compiledSass = await compileSass(stylesheetPath, sassOutputPath, themeComponentsDir);
  if (compiledSass) {
    console.log(`Styles compiled: style.css`);
  }

  if (!isWatch) {
    for (const pipeline of pipelines) {
      await mkdir(path.dirname(pipeline.outputPath), { recursive: true });
      const cmd = interpolateCommand(pipeline.build, pipeline);
      await runPipelineCommand(pipeline.name, cmd, themeDir);
      console.log(`Style pipeline compiled: ${pipeline.name} -> ${path.relative(PROJECT_ROOT, pipeline.outputPath)}`);
    }
  } else {
    let compileTimer;
    let compileQueue = Promise.resolve();
    const watchers = [];
    const pipelineChildren = [];

    for (const directory of [stylesDir, themeComponentsDir, SHARED_COMPONENTS_DIR]) {
      if (!existsSync(directory)) continue;

      const watcher = watch(directory, { recursive: true }, (_eventType, filename) => {
        if (filename && !/\.(sass|scss)$/i.test(filename.toString())) return;

        clearTimeout(compileTimer);
        compileTimer = setTimeout(() => {
          compileQueue = compileQueue
            .then(() => compileSass(stylesheetPath, sassOutputPath, themeComponentsDir))
            .then((didCompile) => {
              if (didCompile) console.log("Styles recompiled.");
            })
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

    for (const pipeline of pipelines) {
      await mkdir(path.dirname(pipeline.outputPath), { recursive: true });
      if (pipeline.watch) {
        const cmd = interpolateCommand(pipeline.watch, pipeline);
        const child = spawn(cmd, {
          shell: true,
          stdio: "inherit",
          env: buildPipelineEnv(PROJECT_ROOT, themeDir),
        });
        pipelineChildren.push(child);
        child.on("error", (error) => {
          console.error(`Style pipeline "${pipeline.name}" watcher failed:`, error);
        });
      } else {
        const cmd = interpolateCommand(pipeline.build, pipeline);
        await runPipelineCommand(pipeline.name, cmd, themeDir);
      }
    }

    const stopAll = () => {
      for (const activeWatcher of watchers) activeWatcher.close();
      for (const child of pipelineChildren) {
        if (child.exitCode === null && child.signalCode === null) {
          child.kill("SIGTERM");
        }
      }
    };
    process.on("SIGINT", stopAll);
    process.on("SIGTERM", stopAll);

    console.log("Watching style files for changes.");
  }
}

export { compileSass };
