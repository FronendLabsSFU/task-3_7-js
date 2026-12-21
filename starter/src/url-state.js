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
  throw new Error("Перенесите readFiltersFromUrl() из задания 3.6");
}

// ПЕРЕНОС из 3.6: без изменений.
export function createUrlWithFilters(filters, currentUrl) {
  throw new Error("Перенесите createUrlWithFilters() из задания 3.6");
}

// ПЕРЕНОС из 3.6: без изменений.
export function writeFiltersToHistory(filters, mode = "replace") {
  throw new Error("Перенесите writeFiltersToHistory() из задания 3.6");
}
