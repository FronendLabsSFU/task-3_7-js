export const DEFAULT_FILTERS = Object.freeze({
  query: "",
  category: "all",
  onlyInStock: false,
  sort: "default",
});

const ALLOWED_SORTS = new Set([
  "default",
  "price-asc",
  "price-desc",
  "rating-desc",
  "title-asc",
]);

// ПЕРЕНОС из 3.6: без изменений.
export function readFiltersFromUrl(url, availableCategories) {
  const query = String(url.searchParams.get("query") ?? "").trim();
  const rawCategory = url.searchParams.get("category");
  const rawSort = url.searchParams.get("sort");

  return {
    query,
    category: availableCategories.includes(rawCategory)
      ? rawCategory
      : DEFAULT_FILTERS.category,
    onlyInStock: url.searchParams.get("stock") === "1",
    sort: ALLOWED_SORTS.has(rawSort) ? rawSort : DEFAULT_FILTERS.sort,
  };
}

// ПЕРЕНОС из 3.6: без изменений.
export function createUrlWithFilters(filters, currentUrl) {
  const url = new URL(currentUrl);
  const query = String(filters.query ?? "").trim();

  if (query) {
    url.searchParams.set("query", query);
  } else {
    url.searchParams.delete("query");
  }

  if (filters.category && filters.category !== DEFAULT_FILTERS.category) {
    url.searchParams.set("category", filters.category);
  } else {
    url.searchParams.delete("category");
  }

  if (filters.onlyInStock) {
    url.searchParams.set("stock", "1");
  } else {
    url.searchParams.delete("stock");
  }

  if (filters.sort && filters.sort !== DEFAULT_FILTERS.sort) {
    url.searchParams.set("sort", filters.sort);
  } else {
    url.searchParams.delete("sort");
  }

  return url;
}

// ПЕРЕНОС из 3.6: без изменений.
export function writeFiltersToHistory(filters, mode = "replace") {
  const nextUrl = createUrlWithFilters(filters, window.location.href);

  if (mode === "push") {
    history.pushState(null, "", nextUrl);
    return;
  }

  history.replaceState(null, "", nextUrl);
}
