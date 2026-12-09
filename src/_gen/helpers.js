import fs from 'node:fs';
import path from 'node:path';
import pug from 'pug';

const INCLUDES_DIR = path.resolve(process.cwd(), 'theme/_includes');
const COMPONENTS_DIR = path.join(INCLUDES_DIR, 'components');

export default {
  withBase(path = '', base = '') {
    if (/^https?:\/\//i.test(path)) return path;
    const cleanBase = base.replace(/\/+$/, '');
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return `${cleanBase}${normalizedPath}`;
  },
  component(name, data = {}) {
    // Resolves: theme/_includes/components/<name>/<name>.pug
    // Fallback: theme/_includes/components/<name>.pug
    const nestedPath = path.join(COMPONENTS_DIR, name, `${name}.pug`);
    const flatPath = path.join(COMPONENTS_DIR, `${name}.pug`);
    const filePath = fs.existsSync(nestedPath) ? nestedPath : flatPath;

    if (!fs.existsSync(filePath)) {
      throw new Error(`[helpers.component] Component "${name}" not found at ${nestedPath}`);
    }

    return pug.renderFile(filePath, {
      basedir: INCLUDES_DIR,
      // Keep cache off in dev so editing a component hot-reloads immediately
      cache: process.env.NODE_ENV === 'production',
      ...data
    });
  }

}