import fs from "node:fs";
import path from "node:path";
import pug from "pug";

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function getIncludesDir() {
  return path.resolve(process.cwd(), "theme", "_includes");
}

function getComponentsDir() {
  return path.join(getIncludesDir(), "components");
}

function getSharedComponentsDir() {
  return path.resolve(process.cwd(), "components");
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function findComponentInDir(componentName, componentsDir) {
  if (!fs.existsSync(componentsDir)) {
    return null;
  }

  const nestedDir = path.join(componentsDir, componentName);
  const exactNestedPath = path.join(nestedDir, `${componentName}.pug`);
  if (fs.existsSync(exactNestedPath)) {
    return exactNestedPath;
  }

  if (fs.existsSync(nestedDir) && fs.statSync(nestedDir).isDirectory()) {
    const pugFiles = fs
      .readdirSync(nestedDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".pug"))
      .map((entry) => entry.name)
      .sort();

    if (pugFiles.length === 1) {
      return path.join(nestedDir, pugFiles[0]);
    }

    if (pugFiles.length > 1) {
      throw new Error(
        `Component "${componentName}" has multiple .pug files (${pugFiles.join(", ")}) and none named "${componentName}.pug".`
      );
    }
  }

  const flatPath = path.join(componentsDir, `${componentName}.pug`);
  if (fs.existsSync(flatPath)) {
    return flatPath;
  }

  return null;
}

export function resolveComponentPath(componentName, componentsDir = getComponentsDir()) {
  if (typeof componentName !== "string" || !/^[\w-]+$/.test(componentName)) {
    throw new Error(
      `Invalid component name "${componentName}". Expected letters, numbers, underscores, or hyphens (e.g. "card").`
    );
  }

  const found = findComponentInDir(componentName, componentsDir);
  if (found) {
    return found;
  }

  throw new Error(
    `Component "${componentName}" not found under ${componentsDir}.`
  );
}

export function resolveComponentFile(
  componentName,
  {
    themeComponentsDir = getComponentsDir(),
    sharedComponentsDir = getSharedComponentsDir(),
  } = {}
) {
  if (typeof componentName !== "string" || !/^[\w-]+$/.test(componentName)) {
    throw new Error(
      `Invalid component name "${componentName}". Expected letters, numbers, underscores, or hyphens (e.g. "card").`
    );
  }

  const themePath = findComponentInDir(componentName, themeComponentsDir);
  if (themePath) {
    return {
      filePath: themePath,
      componentsDir: themeComponentsDir,
      isOverride: true,
    };
  }

  const sharedPath = findComponentInDir(componentName, sharedComponentsDir);
  if (sharedPath) {
    return {
      filePath: sharedPath,
      componentsDir: sharedComponentsDir,
      isOverride: false,
    };
  }

  throw new Error(
    `Component "${componentName}" not found under ${themeComponentsDir} or ${sharedComponentsDir}.`
  );
}

export function resolveFromData(dataPath, sources = []) {
  if (typeof dataPath !== "string" || !dataPath.trim()) {
    throw new Error(`"fromData" must be a non-empty dot-separated data path (e.g. "courses" or "site.hero").`);
  }

  const segments = dataPath.trim().split(".");
  if (segments.some((segment) => !segment || FORBIDDEN_KEYS.has(segment))) {
    throw new Error(`Invalid "fromData" path "${dataPath}".`);
  }

  for (const source of sources) {
    if (!source || typeof source !== "object") continue;

    let current = source;
    let matched = true;

    for (const segment of segments) {
      if (current === null || typeof current !== "object" || !Object.hasOwn(current, segment)) {
        matched = false;
        break;
      }
      current = current[segment];
    }

    if (matched) {
      return { found: true, value: current };
    }
  }

  return { found: false, value: undefined };
}

function pickSharedGlobals(globals = {}, ctx = null) {
  const safeCtx = ctx && typeof ctx === "object" ? ctx : {};
  return {
    ...globals,
    collections: safeCtx.collections ?? globals.collections ?? {},
    data: safeCtx.data ?? globals.data,
    navigation: safeCtx.navigation ?? globals.navigation,
    page: safeCtx.page ?? globals.page,
    site: safeCtx.site ?? globals.site,
    helpers: safeCtx.helpers ?? globals.helpers,
  };
}

export function renderComponent(name, props = {}, options = {}) {
  const {
    ctx = null,
    globals = {},
    source = null,
    themeIncludesDir = getIncludesDir(),
    themeComponentsDir = path.join(themeIncludesDir, "components"),
    sharedComponentsDir = getSharedComponentsDir(),
  } = options;

  const includesDir = themeIncludesDir;
  const location = source ? ` (in ${source})` : "";

  let resolved;
  try {
    resolved = resolveComponentFile(name, { themeComponentsDir, sharedComponentsDir });
  } catch (error) {
    throw new Error(`[component] ${error.message}${location}`, { cause: error });
  }

  const safeProps = isPlainObject(props) ? props : {};
  if (Object.hasOwn(safeProps, "from-data")) {
    throw new Error(`[component] "from-data" is no longer supported; use "fromData"${location}.`);
  }
  const { fromData: fromDataPath, ...explicitProps } = safeProps;
  const sharedGlobals = pickSharedGlobals(globals, ctx);

  let fromDataProps = {};
  if (fromDataPath !== undefined) {
    let lookup;
    try {
      lookup = resolveFromData(fromDataPath, [ctx, globals]);
    } catch (error) {
      throw new Error(`[component] ${error.message}${location}`, { cause: error });
    }

    if (!lookup.found) {
      throw new Error(
        `[component] "fromData" path "${fromDataPath}" was not found in global data${location}.`
      );
    }

    if (Array.isArray(lookup.value)) {
      fromDataProps = { items: lookup.value };
    } else if (isPlainObject(lookup.value)) {
      fromDataProps = lookup.value;
    } else {
      throw new Error(
        `[component] "fromData" path "${fromDataPath}" must resolve to an object or array${location}.`
      );
    }
  }

  const mergedProps = {
    ...fromDataProps,
    ...explicitProps,
  };

  const renderLocals = {
    basedir: resolved.isOverride ? includesDir : resolved.componentsDir,
    cache: process.env.NODE_ENV === "production",
    ...sharedGlobals,
    ...mergedProps,
    props: mergedProps,
    ctx: ctx && typeof ctx === "object" ? ctx : {},
  };

  try {
    return pug.renderFile(resolved.filePath, renderLocals);
  } catch (error) {
    throw new Error(
      `[component] Failed to render "${name}"${location}: ${error.message}`,
      { cause: error }
    );
  }
}
