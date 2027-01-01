
import { buildTagPages } from './tagging.js';
import { buildFolderPages } from './foldering.js';
import {
    createCollectionViewFilter,
    getCollectionViews,
    sortCollectionItems,
} from './collectionViews.js';
import createTagListingsTemplate from './../tag-listings.11ty.js';
import createFolderListingsTemplate from './../folder-listings.11ty.js';

export default function manageRenderingMappings(eleventyConfig, renderingMappings, dateTimezone = "UTC") {
    console.debug(`> Processing rendering mappings for collections`);
    for (const map of renderingMappings) {
        // Check if the necessary properties exist before proceeding
        if (!map.collection) {
            throw new Error(`Mapping for "${map.collection}" must have at least one of the following: collection`);
        }
        console.debug("  * Processing rendering specifications for ", map.collection)

        const listTemplateRelPaths = [];
        const collectionViews = getCollectionViews(map);

        // Handle tag listings if specified in the mapping
        if (map["tag-listing"]) {
            if(!map["tag-listing"].path || !map["tag-listing"].layout){
                throw new Error(`Tag listing for "${map.collection}" requires a "path" property and "layout" property`);
            }
            const tagListing = map["tag-listing"];
            const tagCollection = `${map.collection}Tags`;
            console.debug("    -> Setting up tags for this collection");
            
            eleventyConfig.addCollection(tagCollection, (collectionApi) => {
                const articles = collectionApi.getAll().filter((item) => {
                    const inputPath = item.inputPath.replace(/\\/g, "/");
                    return inputPath.startsWith(`./content/${map.source}/`);
                });

                return buildTagPages(articles, map.collection, tagListing.path, tagListing.tags);
            });
            console.debug("      - Added a tag collection: ", tagCollection);

            eleventyConfig.addTemplate(
                `${tagListing.path.replace(/^\/+|\/+$/g, "")}/index.11ty.js`,
                createTagListingsTemplate({
                    layout: tagListing.layout,
                    collection: tagCollection,
                })
            );
            console.debug("      - Added a tag template to go with");
        }

        // Handle folder listings if specified in the mapping
        if (map["folder-listing"]) {
            if(!map["folder-listing"].path || !map["folder-listing"].layout){
                throw new Error(`Folder listing for "${map.collection}" requires a "path" property and "layout" property`);
            }
            const folderListing = map["folder-listing"];
            const folderCollection = `${map.collection}Folders`;
            console.debug("  Setting up folders for this collection");

            eleventyConfig.addCollection(folderCollection, (collectionApi) => {
                const resources = collectionApi.getAll().filter((item) => {
                    const inputPath = item.inputPath.replace(/\\/g, "/");
                    return inputPath.startsWith(`./content/${map.source}/`);
                });

                return buildFolderPages(resources, folderListing);
            });
            console.debug("      - Added a folder collection: ", folderCollection);

            eleventyConfig.addTemplate(
                `${folderListing.path.replace(/^\/+|\/+$/g, "")}/index.11ty.js`,
                createFolderListingsTemplate({
                    layout: folderListing.layout,
                    collection: folderCollection,
                    metadata: folderListing.folders
                })
            );
            console.debug("      - Added a folder template to go with");
        }

        // Manage main listing if specified in the mapping
        if (map.listing) {

            if(!map.listing.path || !map.listing.layout){
                throw new Error(`The main listing for "${map.collection}" requires a "path" property and "layout" property`);
            }
            listTemplateRelPaths.push(map.listing.path);
            console.debug("    -> Setting up main listing for this collection");

            eleventyConfig.addTemplate(`${map.listing.path}/index.md`, "", {
                layout: `layouts/${map.listing.layout}.pug`,
                pagination: {
                    ...map.listing.pagination,
                    data: `collections.${map.collection}`,
                    alias: map.collection,
                },
            });
            console.debug("      - Added template for the main listing");
        }

        for (const view of collectionViews) {
            if (!view.listing) continue;

            const listing = view.listing;
            const listingPath = listing.path.replace(/^\/+|\/+$/g, "");
            listTemplateRelPaths.push(listing.path);
            eleventyConfig.addTemplate(`${listingPath}/index.md`, "", {
                layout: `layouts/${listing.layout}.pug`,
                pagination: {
                    ...listing.pagination,
                    data: `collections.${view.collectionName}`,
                    alias: view.collectionName,
                },
            });
            console.debug(`      - Added ${view.name} collection view listing at ${listing.path}`);
        }

        const listingTemplatePaths = new Set(
            listTemplateRelPaths
                .filter(Boolean)
                .map((listingPath) =>
                    `./content/${listingPath.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "")}/index.md`
                )
        );

        //Get the right items from the collection
        const getMappedItems = (collectionApi) => {
            const items = collectionApi.getAll().filter((item) => {
                const inputPath = item.inputPath.replace(/\\/g, "/");
                return (
                    inputPath.startsWith(`./content/${map.source}/`) &&
                    !listingTemplatePaths.has(inputPath)
                );
            });

            return sortCollectionItems(items, map.sortBy, map.sortOrder);
        };

        // Add the collection to eleventy
        eleventyConfig.addCollection(map.collection, getMappedItems);
        console.debug("    -> Declaring the collection with eleventy");


        for (const view of collectionViews) {
            const filterItem = createCollectionViewFilter(view.where, {
                timeZone: dateTimezone,
            });
            eleventyConfig.addCollection(view.collectionName, (collectionApi) => {
                const items = getMappedItems(collectionApi).filter((item) =>
                    filterItem(item.data)
                );
                return sortCollectionItems(items, view.sortBy, view.sortOrder);
            });
        }
    }
}