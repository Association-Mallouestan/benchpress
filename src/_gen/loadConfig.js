import fs from "node:fs";
import path from "node:path";
import { readFile } from "node:fs/promises";
import yaml from "js-yaml";

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export async function loadYamlFile(filePath, { required = true, defaultValue = null } = {}) {
  let rawContent;
  try {
    rawContent = await readFile(filePath, "utf8");
  } catch (error) {
    if (!required && error.code === "ENOENT") {
      return defaultValue;
    }
    throw new Error(`Failed to read YAML file "${filePath}": ${error.message}`, { cause: error });
  }

  try {
    const parsed = yaml.load(rawContent);
    return parsed === undefined ? defaultValue : parsed;
  } catch (error) {
    throw new Error(`Failed to parse YAML file "${filePath}": ${error.message}`, { cause: error });
  }
}

export async function loadMainConfig(filePath = "config/main.yml") {
  const main = await loadYamlFile(filePath, { required: false, defaultValue: {} });
  if (!isPlainObject(main)) {
    throw new Error(`"${filePath}" must contain a YAML mapping object.`);
  }
  return main;
}

export async function loadVirtualResources(filePath = "config/virtual.yml") {
  const virtualResources = await loadYamlFile(filePath, { required: false, defaultValue: [] });
  if (!Array.isArray(virtualResources)) {
    throw new Error(`"${filePath}" must contain a list of virtual resources.`);
  }
  return virtualResources;
}

export async function loadThemeCacheConfig(filePath = "theme/cache.yaml") {
  const cacheConfig = await loadYamlFile(filePath, { required: true });
  if (!isPlainObject(cacheConfig)) {
    throw new Error(`"${filePath}" must contain a YAML mapping object.`);
  }
  return cacheConfig;
}

export function loadYamlDirectory(dirPath) {
  const dataByFileName = {};

  if (!fs.existsSync(dirPath)) {
    return dataByFileName;
  }

  const files = fs
    .readdirSync(dirPath, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(ya?ml)$/i.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  for (const file of files) {
    const fullPath = path.join(dirPath, file);
    const fileKey = path.parse(file).name;
    const rawContent = fs.readFileSync(fullPath, "utf8");
    dataByFileName[fileKey] = yaml.load(rawContent) ?? null;
  }

  return dataByFileName;
}
