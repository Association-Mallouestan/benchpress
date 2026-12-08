export default {
    withBase(path = '', base = '') {
      if (/^https?:\/\//i.test(path)) return path;
      const cleanBase = base.replace(/\/+$/, '');
      const normalizedPath = path.startsWith('/') ? path : `/${path}`;
      return `${cleanBase}${normalizedPath}`;
    }
}