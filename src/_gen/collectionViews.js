const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidDateOnly(value) {
    if (!DATE_ONLY_PATTERN.test(value)) return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function dateInTimeZone(date, timeZone) {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.year}-${values.month}-${values.day}`;
}

function calendarDate(value, timeZone) {
    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) return null;
        if (
            value.getUTCHours() === 0 &&
            value.getUTCMinutes() === 0 &&
            value.getUTCSeconds() === 0 &&
            value.getUTCMilliseconds() === 0
        ) {
            return value.toISOString().slice(0, 10);
        }
        return dateInTimeZone(value, timeZone);
    }

    if (typeof value !== "string") return null;
    if (isValidDateOnly(value)) return value;

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : dateInTimeZone(date, timeZone);
}

function isMissing(value) {
    return value === undefined || value === null;
}

function valuesEqual(left, right, today, timeZone) {
    if (Object.is(left, right)) return true;
    if (isMissing(left) || isMissing(right)) return false;

    const leftDate = calendarDate(left, timeZone);
    const rightDate = right === "today" ? today : calendarDate(right, timeZone);
    return leftDate !== null && rightDate !== null && leftDate === rightDate;
}

function comparison(left, right, today, timeZone) {
    if (typeof left === "number" && typeof right === "number") {
        if (!Number.isFinite(left) || !Number.isFinite(right)) return null;
        return left - right;
    }

    const leftDate = calendarDate(left, timeZone);
    const rightDate = right === "today" ? today : calendarDate(right, timeZone);
    if (leftDate === null || rightDate === null) return null;
    return leftDate.localeCompare(rightDate);
}

function containsValue(fieldValue, value, today, timeZone) {
    if (Array.isArray(fieldValue)) {
        return fieldValue.some((item) => valuesEqual(item, value, today, timeZone));
    }
    return typeof fieldValue === "string" &&
        typeof value === "string" &&
        fieldValue.includes(value);
}

export function collectionViewCollectionName(collection, viewName) {
    return `${collection}${viewName[0].toUpperCase()}${viewName.slice(1)}`;
}

export function getCollectionViews(mapping) {
    const views = Object.entries(mapping.collectionViews ?? {}).map(([name, view]) => ({
        name,
        collectionName: collectionViewCollectionName(mapping.collection, name),
        where: view.where,
        sortBy: view.sortBy ?? mapping.sortBy,
        sortOrder: view.sortOrder ?? mapping.sortOrder ?? "asc",
        listing: view.listing,
    }));

    const dateSplit = mapping.dateSplit;
    if (!dateSplit) return views;

    for (const [name, operator, sortOrder, listingKey] of [
        ["ante", "lt", "desc", "anteListing"],
        ["post", "gte", "asc", "postListing"],
    ]) {
        const listing = dateSplit[listingKey];
        if (!listing) continue;

        views.push({
            name,
            collectionName: collectionViewCollectionName(mapping.collection, name),
            where: {
                field: dateSplit.key,
                operator,
                value: "today",
            },
            sortBy: dateSplit.key,
            sortOrder,
            listing,
        });
    }

    return views;
}

export function createCollectionViewFilter(
    where,
    { timeZone = "UTC", now = new Date() } = {}
) {
    const today = dateInTimeZone(now, timeZone);

    return (data) => {
        const value = data?.[where.field];
        if (where.operator === "notExists") return isMissing(value);
        if (isMissing(value)) return false;

        switch (where.operator) {
            case "eq":
                return valuesEqual(value, where.value, today, timeZone);
            case "ne":
                return !valuesEqual(value, where.value, today, timeZone);
            case "in":
            case "notIn": {
                const candidates = Array.isArray(value) ? value : [value];
                const matches = candidates.some((candidate) =>
                    where.value.some((expected) =>
                        valuesEqual(candidate, expected, today, timeZone)
                    )
                );
                return where.operator === "in" ? matches : !matches;
            }
            case "contains":
                return containsValue(value, where.value, today, timeZone);
            case "exists":
                return true;
            case "lt":
            case "lte":
            case "gt":
            case "gte": {
                const result = comparison(value, where.value, today, timeZone);
                if (result === null) return false;
                if (where.operator === "lt") return result < 0;
                if (where.operator === "lte") return result <= 0;
                if (where.operator === "gt") return result > 0;
                return result >= 0;
            }
            default:
                return false;
        }
    };
}

export function sortCollectionItems(items, sortBy, sortOrder = "asc") {
    if (!sortBy) return items;

    const direction = sortOrder === "desc" ? -1 : 1;
    items.sort((a, b) => {
        const left = a.data[sortBy];
        const right = b.data[sortBy];
        if (
            typeof left === "number" &&
            typeof right === "number" &&
            Number.isFinite(left) &&
            Number.isFinite(right)
        ) {
            return direction * (left - right);
        }
        const compareAsDates =
            sortBy === "date" ||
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

    return items;
}
