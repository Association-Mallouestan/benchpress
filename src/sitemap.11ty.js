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

  render({ collections, site, sitemapListings, sitemapGroupListings = [] }) {
    const baseUrl = site.url.replace(/\/+$/, "");
    const basePath = (site.basePath || "/").replace(/^\/+|\/+$/g, "");
    const siteRoot = new URL(`${basePath ? `${basePath}/` : ""}`, `${baseUrl}/`);
    console.debug("> Rendering the sitemap.xml");
    console.debug("  Using as base url:", baseUrl);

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
    console.debug("  Sorted the content so newest content first for caching purposes");
    

    const paginationUrls = sitemapListings.flatMap(({ collection, path, pageSize }) => {
      const pageCount = Math.ceil((collections[collection] || []).length / pageSize);
      return Array.from(
        { length: Math.max(0, pageCount - 1) },
        (_, index) => `/${path}/${index + 1}/`
      );
    });
    console.debug("  Added paginationUrls");

    const groupListingUrls = sitemapGroupListings.flatMap(({ collection, path }) =>
      (collections[collection] || []).map((group) => `/${path}/${group.slug}/`)
    );
    console.debug("  Added groupBy based urls");

    const pageUrls = [...new Set(
      [...contentUrls, ...paginationUrls, ...groupListingUrls]
        .map((url) => new URL(url.replace(/^\/+/, ""), siteRoot).href)
    )];
    console.debug("  Added page urls");


    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...pageUrls.map((url) => `  <url><loc>${escapeXml(url)}</loc></url>`),
      "</urlset>",
      "",
    ].join("\n");
  }
}
