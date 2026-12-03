export default class CacheCollections {
  data() {
    return {
      permalink: "/cache-collections.json",
      eleventyExcludeFromCollections: true,
    };
  }

  render({ collections, cacheCollections }) {
    const collectionUrls = Object.fromEntries(
      cacheCollections.map((name) => {
        const items = collections[name];
        if (!Array.isArray(items)) {
          throw new Error(`Configured cache collection "${name}" was not found.`);
        }

        return [
          name,
          items
            .map((item) => item.url)
            .filter((url) => typeof url === "string" && url.startsWith("/")),
        ];
      })
    );

    return JSON.stringify(collectionUrls);
  }
}
