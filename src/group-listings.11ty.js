export default function createGroupListingsTemplate({ layout, collection }) {
    return class GroupListingsTemplate {
        data() {
            return {
                layout: `layouts/${layout}.pug`,
                pagination: {
                    data: `collections.${collection}`,
                    size: 1,
                    alias: "groupPage",
                },
            };
        }

        render() {
            return "";
        }
    };
}
