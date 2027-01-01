# Collection Views

Collection views let a mapping expose filtered subsets of a collection without duplicating content. Each view is an independent query: views can overlap, and an item can appear in more than one view.

## Define views in a collection mapping

Add a `collection-views` mapping keyed by lowercase kebab-case names. Each view requires a single `where` condition. `sortBy` and `sortOrder` can override the mapping's collection sort.

```yaml
collection: events
source: events
permalink: /events/:slug
layout: event

collection-views:
  upcoming:
    where:
      field: startDate
      operator: gte
      value: today
    sortBy: startDate
    sortOrder: asc
    listing:
      path: events/upcoming
      layout: event-list
      pagination:
        size: 12

  past:
    where:
      field: startDate
      operator: lt
      value: today
    sortBy: startDate
    sortOrder: desc
    listing:
      path: events/past
      layout: event-list
      pagination:
        size: 12

  featured:
    where:
      field: featured
      operator: eq
      value: true

  workshops:
    where:
      field: tags
      operator: contains
      value: workshop
```

The view names become PascalCase suffixes on the collection name: the example adds `eventsUpcoming`, `eventsPast`, `eventsFeatured`, and `eventsWorkshops`. In templates, use `collections.eventsUpcoming` to access a view. A listing template also exposes its current page through the pagination alias with that same name.

Views without a `listing` are available to templates but do not generate a page. A listing requires `path`, `layout`, and a positive `pagination.size`; Benchpress generates the listing and includes its paginated URLs in `sitemap.xml`.

## Filter operators

Every `where` condition has a `field` and an `operator`. Most operators also require a `value`.

| Operator | Meaning |
| --- | --- |
| `eq` / `ne` | Field equals / does not equal the value |
| `in` / `not-in` | Field is / is not one of the listed values; array fields match if any element matches |
| `contains` | Array field contains the value, or string field contains the substring |
| `exists` / `not-exists` | Field has a non-null value / is missing or null; no `value` is used |
| `lt`, `lte`, `gt`, `gte` | Number or date comparison: less than, less than or equal, greater than, or greater than or equal |

For example, `in` can select items from a set of categories:

```yaml
collection-views:
  practical-guides:
    where:
      field: category
      operator: in
      value:
        - gardening
        - woodworking
```

Missing fields do not match value comparisons. Use `not-exists` when a view should specifically select items that lack a field.

## Date views and “today”

Set `value: today` in a date condition to compare against the current calendar date:

```yaml
where:
  field: startDate
  operator: gte
  value: today
```

Benchpress interprets `today` using `date-timezone` in `config/main.yml`; it defaults to `UTC` and must be a valid IANA time zone, such as `Europe/Paris`. Date comparisons use calendar days, so a date-only item scheduled for today stays in the upcoming view for the full day. Items with missing or invalid dates do not match a date range.

## Existing `date-split` mappings

`date-split` remains supported for compatibility. It creates the legacy `<collection>Ante` and `<collection>Post` views for before-today and today-or-later items, respectively. New mappings should use named `collection-views` for clearer collection names and for filters other than dates.

See [Configuration & Data](../configuration/) for the full collection mapping reference and the legacy `date-split` syntax.
