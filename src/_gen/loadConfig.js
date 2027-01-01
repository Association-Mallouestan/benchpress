import path from "node:path";
import { readFile } from "node:fs/promises";
import yaml from "js-yaml";

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function validateCamelCaseKeys(value, filePath, parentPath = "") {
  if (Array.isArray(value)) {
    value.forEach((item, index) => validateCamelCaseKeys(item, filePath, `${parentPath}[${index}]`));
    return;
  }
  if (!isPlainObject(value)) return;

  for (const [key, nestedValue] of Object.entries(value)) {
    const keyPath = parentPath ? `${parentPath}.${key}` : key;
    if (!/^[a-z][a-zA-Z0-9]*$/.test(key)) {
      throw new Error(`"${filePath}" setting "${keyPath}" must use camelCase.`);
    }
    validateCamelCaseKeys(nestedValue, filePath, keyPath);
  }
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
  validateCamelCaseKeys(main, filePath);
  if (Object.hasOwn(main, "dateTimezone")) {
    if (typeof main.dateTimezone !== "string" || !main.dateTimezone.trim()) {
      throw new Error(`"${filePath}" dateTimezone must be a non-empty IANA time zone.`);
    }
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: main.dateTimezone });
    } catch (error) {
      throw new Error(`"${filePath}" dateTimezone must be a valid IANA time zone.`, { cause: error });
    }
  }
  return main;
}

export async function loadVirtualResources(filePath = "config/virtual.yml") {
  const virtualResources = await loadYamlFile(filePath, { required: false, defaultValue: [] });
  if (!Array.isArray(virtualResources)) {
    throw new Error(`"${filePath}" must contain a list of virtual resources.`);
  }
  for (const [index, resource] of virtualResources.entries()) {
    if (isPlainObject(resource) && Object.hasOwn(resource, "external-url")) {
      throw new Error(`"${filePath}" virtual resource ${index + 1} setting "external-url" must use camelCase (externalUrl).`);
    }
  }
  return virtualResources;
}

export function resolveThemeDir(main = {}, env = process.env) {
  const rawTheme = env.THEME_DIR ?? main?.theme ?? "theme";
  if (typeof rawTheme !== "string" || !rawTheme.trim()) {
    throw new Error(`Theme directory must be a non-empty relative path (got "${rawTheme}").`);
  }

  const normalized = rawTheme.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  if (
    path.isAbsolute(rawTheme) ||
    !normalized ||
    normalized.split("/").some((part) => part === "." || part === "..")
  ) {
    throw new Error(`Theme directory "${rawTheme}" must be a relative path inside the site root.`);
  }

  return normalized;
}

export async function loadThemeCacheConfig(filePath = "theme/cache.yaml") {
  const cacheConfig = await loadYamlFile(filePath, { required: true });
  if (!isPlainObject(cacheConfig)) {
    throw new Error(`"${filePath}" must contain a YAML mapping object.`);
  }
  validateCamelCaseKeys(cacheConfig, filePath);
  return cacheConfig;
}
