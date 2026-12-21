import {
  ApiError,
  createProductsUrl,
  getCategories,
  getProductById,
  getProducts,
  getProductsByIds,
} from "./api.js";
import {
  addItem,
  applyPromoCode,
  changeQuantity,
  hydrateCart,
  removeItem,
} from "./cart.js";
import { AVAILABLE_CATEGORIES, CATEGORY_META, PAGE_SIZE } from "./catalog-meta.js";
import { debounce } from "./debounce.js";
import {
  announce,
  focusRouteHeading,
  readCatalogOptions,
  render,
  renderCategoryOptions,
  syncFilterControls,
  ui,
} from "./render.js";
import {
  matchRoute,
  navigate,
  shouldHandleNavigation,
} from "./router.js";
import { readCartSnapshot, writeCartSnapshot } from "./storage.js";
import {
  DEFAULT_FILTERS,
  readFiltersFromUrl,
  writeFiltersToHistory,
} from "./url-state.js";

let catalogRequestController = null;
let productRequestController = null;
let availableCategories = [...AVAILABLE_CATEGORIES];

let state = {
  route: matchRoute(new URL(window.location.href)),
  catalogReturnUrl: "/catalog",
  filters: { ...DEFAULT_FILTERS },
  scenario: "normal",
  catalog: {
    status: "idle",
    items: [],
    summary: null,
    page: 0,
    totalPages: 0,
    totalItems: 0,
    hasNextPage: false,
    error: null,
    isLoadingMore: false,
    loadMoreError: null,
    requestPath: "",
  },
  product: {
    status: "idle",
    productId: null,
    data: null,
    error: null,
    requestPath: "",
  },
  cart: {
    items: [],
    promoCode: null,
  },
  cartStatus: "loading",
};

function getErrorMessage(error) {
  return error instanceof Error
    ? error.message
    : "Произошла неизвестная ошибка.";
}

function updateDocumentTitle() {
  if (state.route.name === "catalog") {
    document.title = "DeskLab SPA — каталог";
    return;
  }

  if (state.route.name === "cart") {
    document.title = "Корзина — DeskLab SPA";
    return;
  }

  if (state.route.name === "product") {
    document.title = state.product.data
      ? `${state.product.data.title} — DeskLab SPA`
      : state.product.status === "not-found"
        ? "Товар не найден — DeskLab SPA"
        : "Товар — DeskLab SPA";
    return;
  }

  document.title = "Страница не найдена — DeskLab SPA";
}

function renderApp() {
  render(state);
  updateDocumentTitle();
}

function getRequestParams(page) {
  return {
    ...state.filters,
    page,
    limit: PAGE_SIZE,
    scenario: state.scenario,
  };
}

// ПЕРЕНОС из 3.6: вместо render(state) вызывайте renderApp().
async function loadCatalog({ mode = "replace" } = {}) {
  throw new Error("Перенесите loadCatalog() из задания 3.6");
}

async function loadProductDetails(productId) {
  // TODO: реализуйте route-specific request lifecycle:
  // AbortController → loading → await getProductById() →
  // success / not-found / error → stale request guard → finally.
  console.log("loadProductDetails():", {
    productId,
    currentRoute: state.route,
    previousController: productRequestController,
  });

  state = {
    ...state,
    product: {
      status: "idle",
      productId,
      data: null,
      error: null,
      requestPath: `/api/products/${productId}`,
    },
  };
  renderApp();
}

const debouncedReloadCatalog = debounce(() => {
  loadCatalog({ mode: "replace" });
}, 350);

function commitFilters(nextFilters, historyMode, { debounced = false } = {}) {
  state = {
    ...state,
    filters: nextFilters,
    catalogReturnUrl: `${window.location.pathname}${window.location.search}`,
  };

  syncFilterControls(state.filters);
  writeFiltersToHistory(state.filters, historyMode);
  state.catalogReturnUrl = `${window.location.pathname}${window.location.search}`;

  if (debounced) {
    catalogRequestController?.abort();
    debouncedReloadCatalog();
  } else {
    loadCatalog({ mode: "replace" });
  }
}

function commitCart(nextCart, message) {
  state = {
    ...state,
    cart: nextCart,
    cartStatus: "success",
  };

  // ПЕРЕНОС из 3.6: сохраните state.cart через writeCartSnapshot().
  renderApp();
  announce(message);
}

// ПЕРЕНОС из 3.6: без изменений.
function handleSearchInput() {
  throw new Error("Перенесите handleSearchInput() из задания 3.6");
}

// ПЕРЕНОС из 3.6: без изменений.
function handleDiscreteFilterChange() {
  throw new Error("Перенесите handleDiscreteFilterChange() из задания 3.6");
}

// ПЕРЕНОС из 3.6: без изменений.
function handleResetFilters() {
  throw new Error("Перенесите handleResetFilters() из задания 3.6");
}

// ПЕРЕНОС из 3.6: без изменений.
function handleLoadMore() {
  throw new Error("Перенесите handleLoadMore() из задания 3.6");
}

// ПЕРЕНОС из 3.6: без изменений.
function handleCatalogClick(event) {
  throw new Error("Перенесите handleCatalogClick() из задания 3.6");
}

function handleProductClick() {
  const product = state.product.data;

  if (!product || product.stock === 0) {
    return;
  }

  commitCart(
    addItem(state.cart, product),
    `${product.title} добавлен в корзину`,
  );
}

// ПЕРЕНОС из 3.6: без изменений.
function handleCartClick(event) {
  throw new Error("Перенесите handleCartClick() из задания 3.6");
}

// ПЕРЕНОС из 3.6: без изменений.
function handlePromoSubmit(event) {
  throw new Error("Перенесите handlePromoSubmit() из задания 3.6");
}

// ПЕРЕНОС из 3.6: без изменений.
function handleClearCart() {
  throw new Error("Перенесите handleClearCart() из задания 3.6");
}

function handleScenarioChange() {
  state = {
    ...state,
    scenario: ui.apiScenario.value,
  };
  loadCatalog({ mode: "replace" });
}

function activateRoute({ focus = false } = {}) {
  // Ветка каталога готова. Расширьте эту функцию для
  // product, cart и not-found, а также отменяйте ненужные запросы.
  const route = matchRoute(new URL(window.location.href));
  console.log("activateRoute():", route);

  state = {
    ...state,
    route,
  };

  if (route.name === "catalog") {
    const filters = readFiltersFromUrl(route.url, availableCategories);
    state = {
      ...state,
      filters,
      catalogReturnUrl: `${route.url.pathname}${route.url.search}`,
    };
    syncFilterControls(filters);
    renderApp();
    loadCatalog({ mode: "replace" });
  } else {
    renderApp();
  }

  if (focus) {
    focusRouteHeading(route.name);
  }
}

function handleDocumentClick(event) {
  // TODO:
  // 1. найдите ближайшую a[data-link];
  // 2. проверьте shouldHandleNavigation();
  // 3. вызовите preventDefault();
  // 4. запишите URL через navigate();
  // 5. явно вызовите activateRoute(), потому что pushState()
  //    сам не создаёт событие popstate.
  console.log("handleDocumentClick():", {
    target: event.target,
    pathname: window.location.pathname,
  });
}

function handlePopState(event) {
  // TODO: прочитайте новый window.location и восстановите экран.
  console.log("popstate:", {
    event,
    location: window.location.href,
    historyState: history.state,
  });
}

async function restoreCart() {
  const snapshot = readCartSnapshot();
  const ids = snapshot.items.map((item) => item.productId);

  if (ids.length === 0) {
    state = {
      ...state,
      cart: { items: [], promoCode: snapshot.promoCode },
      cartStatus: "success",
    };
    renderApp();
    return;
  }

  try {
    const result = await getProductsByIds(ids);
    const cart = hydrateCart(snapshot, result.items);

    state = {
      ...state,
      cart,
      cartStatus: "success",
    };
    writeCartSnapshot(cart);
  } catch (error) {
    console.error("Не удалось восстановить корзину:", error);
    state = {
      ...state,
      cart: { items: [], promoCode: null },
      cartStatus: "error",
    };
  }

  renderApp();
}

async function loadCategories() {
  try {
    const categories = await getCategories();
    availableCategories = categories.map((category) => category.value);
    renderCategoryOptions(categories);
  } catch (error) {
    console.error("Не удалось получить категории:", error);
    const fallbackCategories = Object.entries(CATEGORY_META).map(
      ([value, meta]) => ({
        value,
        label: meta.label,
        icon: meta.icon,
        count: 0,
      }),
    );
    availableCategories = [...AVAILABLE_CATEGORIES];
    renderCategoryOptions(fallbackCategories);
  }
}

async function bootstrap() {
  renderApp();
  await Promise.all([loadCategories(), restoreCart()]);

  if (window.location.pathname === "/") {
    navigate(`/catalog${window.location.search}`, { replace: true });
  }

  activateRoute();
}

ui.filtersForm.addEventListener("submit", (event) => event.preventDefault());
ui.search.addEventListener("input", handleSearchInput);
ui.category.addEventListener("change", handleDiscreteFilterChange);
ui.onlyInStock.addEventListener("change", handleDiscreteFilterChange);
ui.sort.addEventListener("change", handleDiscreteFilterChange);
ui.resetFilters.addEventListener("click", handleResetFilters);
ui.productAddToCart.addEventListener("click", handleProductClick);
// ПЕРЕНОС из 3.6: четыре listeners каталога, корзины, промокода и очистки.
ui.catalogRetry.addEventListener("click", () => loadCatalog({ mode: "replace" }));
ui.productRetry.addEventListener("click", () => {
  if (state.route.name === "product") {
    loadProductDetails(state.route.params.productId);
  }
});
ui.loadMore.addEventListener("click", handleLoadMore);
ui.loadMoreRetry.addEventListener("click", handleLoadMore);
ui.apiScenario.addEventListener("change", handleScenarioChange);
document.addEventListener("click", handleDocumentClick);
window.addEventListener("popstate", handlePopState);

bootstrap();
