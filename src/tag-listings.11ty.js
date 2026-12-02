export default function createTagListingsTemplate({ layout, collection }) {
    return class TagListingsTemplate {
        data() {
            return {
                layout: `layouts/${layout}.pug`,
                pagination: {
                    data: `collections.${collection}`,
                    size: 1,
                    alias: "tagPage",
                },
            };
        }

        render() {
            return "";
        }
    };
}
