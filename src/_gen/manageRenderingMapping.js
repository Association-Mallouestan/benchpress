
import { buildTagPages } from './tagging.js';
import { buildFolderPages } from './foldering.js';
import createTagListingsTemplate from './../tag-listings.11ty.js';
import createFolderListingsTemplate from './../folder-listings.11ty.js';

export default function manageRenderingMappings(eleventyConfig, renderingMappings) {
    console.debug(`> Processing rendering mappings for collections`);
    for (const map of renderingMappings) {
        // Check if the necessary properties exist before proceeding
        if (!map.collection) {
            throw new Error(`Mapping for "${map.collection}" must have at least one of the following: collection`);
        }
        console.debug("  * Processing rendering specifications for ", map.collection)

        const listTemplateRelPaths = [];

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
            console.debug("    -> Added a tag template to go with");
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

            // Check if collection is set up for a date-split listing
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

        //Solving template paths to the content folder
        const listingTemplatePaths = new Set(listTemplateRelPaths
                .filter(Boolean)
                .map((listingPath) =>
                    `./content/${listingPath.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "")}/index.md`
                )
        );

        // Manage a date-split listing if specified in the mapping
        if (map["date-split"]) {
            if (!map["date-split"].key) {
                throw new Error(`Date-split listing for "${map.collection}" requires a "key" property to know which date field to use.`);
            } else if (!map["date-split"]["ante-listing"] || !map["date-split"]["post-listing"]) {
                throw new Error(`Date-split listing for "${map.collection}" requires at least one of "ante-listing" or "post-listing" to be defined.`);
            }
            console.debug("    -> Splitting the collection by date using the property: ", map["date-split"].key);

            // Check if a "ante listing" is specified for the date-split listing
            if (map["date-split"]["ante-listing"]) {
                const anteListing = map["date-split"]["ante-listing"];
                if (!(anteListing.path && anteListing.layout)) {
                    throw new Error(`Date-split "ante-listing" for "${map.collection}" requires a "path" and "layout" properties.`);
                }
                listTemplateRelPaths.push(anteListing.path);

                eleventyConfig.addTemplate(`${anteListing.path}/index.md`, "", {
                    layout: `layouts/${anteListing.layout}.pug`,
                    pagination: {
                        ...anteListing.pagination,
                        data: `collections.${map.collection}Ante`,
                        alias: `${map.collection}Ante`,
                    },
                });
                console.debug("      - An ante collection has been set up with at", anteListing.path);
            }

            // Check if a "post listing" is specified for the date-split listing
            if (map["date-split"]["post-listing"]) {
                const postListing = map["date-split"]["post-listing"];
                if (!(postListing.path && postListing.layout)) {
                    throw new Error(`Date-split listing for "${map.collection}" requires when "post-collection" is defined a "path" and "layout" properties.`);
                }
                listTemplateRelPaths.push(postListing.path);

                eleventyConfig.addTemplate(`${postListing.path}/index.md`, "", {
                    layout: `layouts/${postListing.layout}.pug`,
                    pagination: {
                        ...postListing.pagination,
                        data: `collections.${map.collection}Post`,
                        alias: `${map.collection}Post`,
                    },
                });
                console.debug("      - An post collection has been set up at: ", postListing.path);

            }
        }

        //Get the right items from the collection
        const getMappedItems = (collectionApi) => {
            const items = collectionApi.getAll().filter((item) => {
                const inputPath = item.inputPath.replace(/\\/g, "/");
                return (
                    inputPath.startsWith(`./content/${map.source}/`) &&
                    !listingTemplatePaths.has(inputPath)
                );
            });

            //Sort the collection depeding  
            if (map.sortBy) {
                const direction = map.sortOrder === "desc" ? -1 : 1;
                items.sort((a, b) => {
                    const left = a.data[map.sortBy];
                    const right = b.data[map.sortBy];
                    const compareAsDates =
                        map.sortBy === "date" ||
                        left instanceof Date ||
                        right instanceof Date;
                    if (compareAsDates) {
                        const leftDate = left instanceof Date
                            ? left.getTime()
                            : typeof left === "string" && left.trim()
                                ? new Date(left).getTime()
                                : Number.NaN;
                        const rightDate = right instanceof Date
                            ? right.getTime()
                            : typeof right === "string" && right.trim()
                                ? new Date(right).getTime()
                                : Number.NaN;
                        if (Number.isFinite(leftDate) && Number.isFinite(rightDate)) {
                            return direction * (leftDate - rightDate);
                        }
                    }
                    return direction * String(left ?? "").localeCompare(String(right ?? ""));
                });
            }

            return items;
        };

        // Add the collection to eleventy
        eleventyConfig.addCollection(map.collection, getMappedItems);
        console.debug("    -> Declaring the collection with eleventy");


        // Filter and sort the date-split if declared
        if (map["date-split"]) {
            // No need to check for fields as previous condition would have passed and subseuent error thrown

            const dateField = map["date-split"].key;
            const today = map["date-split"].date || new Date().toISOString().slice(0, 10);
            
            const createDateCollection = (upcoming) => (collectionApi) =>
                getMappedItems(collectionApi)
                    // Mainly converting string to date
                    .map((item) => ({
                        item,
                        date: new Date(item.data[dateField]),
                    }))
                    .filter(({ date }) => upcoming ? date >= today : date < today)
                    .sort((a, b) =>
                        upcoming
                            ? a.date.localeCompare(b.date)
                            : b.date.localeCompare(a.date)
                    )
                    .map(({ item }) => item);

            
            if(map["date-split"]["ante-collection"]) {
                eleventyConfig.addCollection(
                    `${map.collection}Ante`,
                    createDateCollection(true)
                );
            }
            console.debug("    -> Declaring the ante collection with eleventy");

            if(map["date-split"]["post-collection"]) {
                eleventyConfig.addCollection(
                    `${map.collection}Post`,
                    createDateCollection(false)
                );
            }
            console.debug("    -> Declaring the post collection with eleventy");
        }
    }
}