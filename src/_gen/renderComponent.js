import fs from "node:fs";
import path from "node:path";
import pug from "pug";

function getIncludesDir() {
  return path.resolve(process.cwd(), "theme", "_includes");
}

function getComponentsDir() {
  return path.join(getIncludesDir(), "components");
}

export function resolveComponentPath(componentName, componentsDir = getComponentsDir()) {
  if (typeof componentName !== "string" || !/^[\w-]+$/.test(componentName)) {
    throw new Error(
      `Invalid component name "${componentName}". Expected letters, numbers, underscores, or hyphens (e.g. "card").`
    );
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

  throw new Error(
    `Component "${componentName}" not found under ${componentsDir}.`
  );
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
  } = options;

  const includesDir = getIncludesDir();
  const componentsDir = path.join(includesDir, "components");

  let filePath;
  try {
    filePath = resolveComponentPath(name, componentsDir);
  } catch (error) {
    const location = source ? ` (in ${source})` : "";
    throw new Error(`[component] ${error.message}${location}`, { cause: error });
  }

  const safeProps = props && typeof props === "object" && !Array.isArray(props) ? props : {};
  const sharedGlobals = pickSharedGlobals(globals, ctx);

  const renderLocals = {
    basedir: includesDir,
    cache: process.env.NODE_ENV === "production",
    ...sharedGlobals,
    ...safeProps,
    props: safeProps,
    ctx: ctx && typeof ctx === "object" ? ctx : {},
  };

  try {
    return pug.renderFile(filePath, renderLocals);
  } catch (error) {
    const location = source ? ` (in ${source})` : "";
    throw new Error(
      `[component] Failed to render "${name}"${location}: ${error.message}`,
      { cause: error }
    );
  }
}
