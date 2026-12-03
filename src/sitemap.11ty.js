function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export default class Sitemap {
  data() {
    return {
      permalink: "/sitemap.xml",
      eleventyExcludeFromCollections: true,
    };
  }

  render({ collections, site, sitemapListings, sitemapTagListings, sitemapFolderListings }) {
    const baseUrl = site.url.replace(/\/+$/, "");
    const contentUrls = collections.all
      .filter((page) => page.url && !page.data.eleventyExcludeFromCollections)
      .map((page) => {
        const date = page.data.date ?? page.data.startDate;
        const timestamp = date == null ? 0 : new Date(date).getTime();
        return {
          url: page.url,
          timestamp: Number.isFinite(timestamp) ? timestamp : 0,
        };
      })
      .sort((a, b) => b.timestamp - a.timestamp)
      .map(({ url }) => url);
    const paginationUrls = sitemapListings.flatMap(({ collection, path, pageSize }) => {
      const pageCount = Math.ceil((collections[collection] || []).length / pageSize);
      return Array.from(
        { length: Math.max(0, pageCount - 1) },
        (_, index) => `/${path}/${index + 1}/`
      );
    });
    const tagListingUrls = sitemapTagListings.flatMap(({ collection, path }) =>
      (collections[collection] || []).map((tag) => `/${path}/${tag.slug}/`)
    );
    const folderListingUrls = sitemapFolderListings.flatMap(({ collection, path }) =>
      (collections[collection] || []).map((folder) => `/${path}/${folder.slug}/`)
    );
    const pageUrls = [...new Set(
      [...contentUrls, ...paginationUrls, ...tagListingUrls, ...folderListingUrls]
        .map((url) => new URL(url, `${baseUrl}/`).href)
    )];

    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...pageUrls.map((url) => `  <url><loc>${escapeXml(url)}</loc></url>`),
      "</urlset>",
      "",
    ].join("\n");
  }
}
