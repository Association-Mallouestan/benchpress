export default function createFolderListingsTemplate({ layout, collection, metadata }) {
    return class FolderListingsTemplate {
        data() {
            return {
                layout: `layouts/${layout}.pug`,
                pagination: {
                    data: `collections.${collection}`,
                    size: 1,
                    alias: "folderPage",
                },
            };
        }

        render() {
            return "";
        }
    };
}
