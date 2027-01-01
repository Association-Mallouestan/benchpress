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
