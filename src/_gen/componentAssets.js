import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import path from "node:path";

async function collectMatchingFiles(directory, extensionRegex) {
  if (!existsSync(directory)) return [];

  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectMatchingFiles(entryPath, extensionRegex)));
    } else if (extensionRegex.test(entry.name)) {
      files.push(entryPath);
    }
  }

  return files;
}

/**
 * Finds component asset files (styles or scripts) across theme overrides
 * (`theme/_includes/components/`) and shared components (`components/`).
 *
 * When a top-level component directory or matching filename exists in the theme
 * override folder, the corresponding entry in the shared folder is skipped so
 * theme overrides replace the shared component cleanly.
 */
export async function findComponentAssets(themeComponentsDir, sharedComponentsDir, extensionRegex) {
  const overriddenDirs = new Set();
  const overriddenFiles = new Set();

  if (existsSync(themeComponentsDir)) {
    const themeEntries = await readdir(themeComponentsDir, { withFileTypes: true });
    for (const entry of themeEntries) {
      if (entry.isDirectory()) {
        overriddenDirs.add(entry.name);
      } else if (extensionRegex.test(entry.name)) {
        overriddenFiles.add(entry.name);
      }
    }
  }

  const files = [];

  if (existsSync(sharedComponentsDir)) {
    const sharedEntries = await readdir(sharedComponentsDir, { withFileTypes: true });
    for (const entry of sharedEntries) {
      const entryPath = path.join(sharedComponentsDir, entry.name);
      if (entry.isDirectory()) {
        if (overriddenDirs.has(entry.name)) continue;
        files.push(...(await collectMatchingFiles(entryPath, extensionRegex)));
      } else if (extensionRegex.test(entry.name)) {
        if (overriddenFiles.has(entry.name)) continue;
        files.push(entryPath);
      }
    }
  }

  files.push(...(await collectMatchingFiles(themeComponentsDir, extensionRegex)));

  return files.sort((left, right) => left.localeCompare(right));
}
