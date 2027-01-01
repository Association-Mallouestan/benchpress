import assert from "node:assert/strict";
import test from "node:test";
import {
    collectionViewCollectionName,
    createCollectionViewFilter,
    getCollectionViews,
} from "../src/_gen/collectionViews.js";

test("today comparisons use calendar dates in the configured time zone", () => {
    const now = new Date("2027-01-01T23:30:00.000Z");
    const isUpcoming = createCollectionViewFilter(
        { field: "startDate", operator: "gte", value: "today" },
        { timeZone: "Europe/Paris", now }
    );

    assert.equal(isUpcoming({ startDate: new Date("2027-01-02T00:00:00.000Z") }), true);
    assert.equal(isUpcoming({ startDate: "2027-01-01" }), false);
    assert.equal(isUpcoming({ startDate: "2027-01-03" }), true);
    assert.equal(isUpcoming({}), false);
});

test("collection view predicates support membership, existence, and numeric ranges", () => {
    const containsTag = createCollectionViewFilter({
        field: "tags",
        operator: "contains",
        value: "workshop",
    });
    const hasFeatureFlag = createCollectionViewFilter({
        field: "featured",
        operator: "exists",
    });
    const isInRange = createCollectionViewFilter({
        field: "attendeeCount",
        operator: "gte",
        value: 10,
    });
    const isFeatured = createCollectionViewFilter({
        field: "featured",
        operator: "eq",
        value: true,
    });
    const hasCategory = createCollectionViewFilter({
        field: "category",
        operator: "in",
        value: ["woodworking", "gardening"],
    });
    const isNotArchived = createCollectionViewFilter({
        field: "archived",
        operator: "not-in",
        value: [true],
    });
    const isUndated = createCollectionViewFilter({
        field: "date",
        operator: "not-exists",
    });

    assert.equal(containsTag({ tags: ["community", "workshop"] }), true);
    assert.equal(containsTag({ tags: ["community"] }), false);
    assert.equal(hasFeatureFlag({ featured: false }), true);
    assert.equal(hasFeatureFlag({}), false);
    assert.equal(isInRange({ attendeeCount: 12 }), true);
    assert.equal(isInRange({ attendeeCount: 8 }), false);
    assert.equal(isFeatured({ featured: true }), true);
    assert.equal(hasCategory({ category: "gardening" }), true);
    assert.equal(hasCategory({ category: "music" }), false);
    assert.equal(isNotArchived({ archived: false }), true);
    assert.equal(isNotArchived({ archived: true }), false);
    assert.equal(isUndated({}), true);
    assert.equal(isUndated({ date: "2027-01-01" }), false);
});

test("legacy date-split definitions retain their collection names and listings", () => {
    const views = getCollectionViews({
        collection: "events",
        "date-split": {
            key: "startDate",
            "ante-listing": { path: "events/past" },
            "post-listing": { path: "events/upcoming" },
        },
    });

    assert.deepEqual(
        views.map(({ collectionName, listing }) => [collectionName, listing.path]),
        [
            ["eventsAnte", "events/past"],
            ["eventsPost", "events/upcoming"],
        ]
    );
});

test("view names create stable PascalCase collection suffixes", () => {
    assert.equal(collectionViewCollectionName("events", "new-arrivals"), "eventsNewArrivals");
});

test("named views include their predicates and optional listings", () => {
    const [view] = getCollectionViews({
        collection: "events",
        "collection-views": {
            upcoming: {
                where: { field: "startDate", operator: "gte", value: "today" },
                sortBy: "startDate",
                sortOrder: "asc",
                listing: {
                    path: "events/upcoming",
                    layout: "event-list",
                    pagination: { size: 12 },
                },
            },
        },
    });

    assert.equal(view.collectionName, "eventsUpcoming");
    assert.equal(view.where.operator, "gte");
    assert.equal(view.listing.path, "events/upcoming");
});
