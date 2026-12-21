export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function readErrorMessage(response) {
  try {
    const payload = await response.json();
    return payload.message ?? `HTTP ${response.status}`;
  } catch {
    return `HTTP ${response.status}`;
  }
}

// ПЕРЕНОС из 3.6: без изменений.
export async function requestJson(url, { signal } = {}) {
  throw new Error("Перенесите requestJson() из задания 3.6");
}

// ПЕРЕНОС из 3.6: без изменений.
export function createProductsUrl({
  query = "",
  category = "all",
  onlyInStock = false,
  sort = "default",
  page = 1,
  limit = 6,
  scenario = "normal",
} = {}) {
  throw new Error("Перенесите createProductsUrl() из задания 3.6");
}

// ПЕРЕНОС из 3.6: без изменений.
export function getProducts({ signal, ...params } = {}) {
  throw new Error("Перенесите getProducts() из задания 3.6");
}

export function getCategories({ signal } = {}) {
  const url = new URL("/api/categories", window.location.origin);
  return requestJson(url, { signal });
}

export function getProductsByIds(ids, { signal } = {}) {
  if (ids.length === 0) {
    return Promise.resolve({ items: [] });
  }

  const url = new URL("/api/products/lookup", window.location.origin);
  url.searchParams.set("ids", ids.join(","));

  return requestJson(url, { signal });
}

export function getProductById(productId, { signal } = {}) {
  const url = new URL(`/api/products/${productId}`, window.location.origin);
  return requestJson(url, { signal });
}
