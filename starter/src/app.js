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
  const isAppend = mode === "append";

  if (
    isAppend &&
    (!state.catalog.hasNextPage || state.catalog.isLoadingMore)
  ) {
    return;
  }

  catalogRequestController?.abort();

  const controller = new AbortController();
  catalogRequestController = controller;

  const page = isAppend ? state.catalog.page + 1 : 1;
  const requestParams = getRequestParams(page);
  const requestUrl = createProductsUrl(requestParams);
  const requestPath = `${requestUrl.pathname}${requestUrl.search}`;

  if (isAppend) {
    state = {
      ...state,
      catalog: {
        ...state.catalog,
        isLoadingMore: true,
        loadMoreError: null,
        requestPath,
      },
    };
  } else {
    state = {
      ...state,
      catalog: {
        ...state.catalog,
        status: "loading",
        items: [],
        summary: null,
        page: 0,
        error: null,
        isLoadingMore: false,
        loadMoreError: null,
        requestPath,
      },
    };
  }

  renderApp();

  try {
    const result = await getProducts({
      ...requestParams,
      signal: controller.signal,
    });

    if (catalogRequestController !== controller) {
      return;
    }

    const items = isAppend
      ? [...state.catalog.items, ...result.items]
      : result.items;

    state = {
      ...state,
      catalog: {
        ...state.catalog,
        status: items.length === 0 ? "empty" : "success",
        items,
        summary: result.summary,
        page: result.pagination.page,
        totalPages: result.pagination.totalPages,
        totalItems: result.pagination.totalItems,
        hasNextPage: result.pagination.hasNextPage,
        error: null,
        isLoadingMore: false,
        loadMoreError: null,
        requestPath,
      },
    };
    renderApp();
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return;
    }

    if (catalogRequestController !== controller) {
      return;
    }

    if (isAppend) {
      state = {
        ...state,
        catalog: {
          ...state.catalog,
          isLoadingMore: false,
          loadMoreError: getErrorMessage(error),
        },
      };
    } else {
      state = {
        ...state,
        catalog: {
          ...state.catalog,
          status: "error",
          items: [],
          summary: null,
          page: 0,
          totalPages: 0,
          totalItems: 0,
          hasNextPage: false,
          error: getErrorMessage(error),
          isLoadingMore: false,
          loadMoreError: null,
        },
      };
    }

    renderApp();
  } finally {
    if (catalogRequestController === controller) {
      catalogRequestController = null;
    }
  }
}

async function loadProductDetails(productId) {
  // TODO: реализуйте route-specific request lifecycle:
  // AbortController → loading → await getProductById() →
  // success / not-found / error → stale request guard → finally.
  productRequestController?.abort();

  const controller = new AbortController();
  productRequestController = controller;
  const requestPath = `/api/products/${productId}`;

  state = {
    ...state,
    product: {
      status: "loading",
      productId,
      data: null,
      error: null,
      requestPath,
    },
  };
  renderApp();

  try {
    const product = await getProductById(productId, {
      signal: controller.signal,
    });

    if (productRequestController !== controller) {
      return;
    }

    if (state.route.name !== "product" || state.route.params.productId !== productId) {
      return;
    }

    state = {
      ...state,
      product: {
        status: "success",
        productId,
        data: product,
        error: null,
        requestPath,
      },
    };
    renderApp();
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return;
    }

    if (productRequestController !== controller) {
      return;
    }

    if (state.route.name !== "product" || state.route.params.productId !== productId) {
      return;
    }

    const isNotFound = error instanceof ApiError && error.status === 404;

    state = {
      ...state,
      product: {
        status: isNotFound ? "not-found" : "error",
        productId,
        data: null,
        error: isNotFound ? null : getErrorMessage(error),
        requestPath,
      },
    };
    renderApp();
  } finally {
    if (productRequestController === controller) {
      productRequestController = null;
    }
  }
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
  writeCartSnapshot(state.cart);
  renderApp();
  announce(message);
}

// ПЕРЕНОС из 3.6: без изменений.
function handleSearchInput() {
  commitFilters(readCatalogOptions(), "replace", { debounced: true });
}

// ПЕРЕНОС из 3.6: без изменений.
function handleDiscreteFilterChange() {
  commitFilters(readCatalogOptions(), "push");
}

// ПЕРЕНОС из 3.6: без изменений.
function handleResetFilters() {
  ui.filtersForm.reset();
  commitFilters({ ...DEFAULT_FILTERS }, "push");
}

// ПЕРЕНОС из 3.6: без изменений.
function handleLoadMore() {
  if (!state.catalog.hasNextPage || state.catalog.isLoadingMore) {
    return;
  }

  loadCatalog({ mode: "append" });
}

// ПЕРЕНОС из 3.6: без изменений.
function handleCatalogClick(event) {
  if (!(event.target instanceof Element)) {
    return;
  }

  const actionButton = event.target.closest('[data-action="add-to-cart"]');

  if (!actionButton) {
    return;
  }

  const productCard = actionButton.closest("[data-product-id]");

  if (!productCard) {
    return;
  }

  const productId = Number(productCard.dataset.productId);
  const product = state.catalog.items.find((item) => item.id === productId);

  if (!product || product.stock === 0) {
    return;
  }

  const nextCart = addItem(state.cart, product);
  commitCart(nextCart, `${product.title} добавлен в корзину`);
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
  if (!(event.target instanceof Element)) {
    return;
  }

  const actionButton = event.target.closest("[data-action]");

  if (!actionButton) {
    return;
  }

  const cartElement = actionButton.closest("[data-product-id]");

  if (!cartElement) {
    return;
  }

  const productId = Number(cartElement.dataset.productId);
  const cartItem = state.cart.items.find((item) => item.productId === productId);

  if (!cartItem) {
    return;
  }

  const action = actionButton.dataset.action;
  let nextCart = state.cart;
  let message = "";

  if (action === "increase-quantity") {
    nextCart = changeQuantity(state.cart, productId, cartItem.quantity + 1);
    message = `Количество ${cartItem.title} увеличено`;
  } else if (action === "decrease-quantity") {
    nextCart = changeQuantity(state.cart, productId, cartItem.quantity - 1);
    message =
      cartItem.quantity === 1
        ? `${cartItem.title} удалён из корзины`
        : `Количество ${cartItem.title} уменьшено`;
  } else if (action === "remove-item") {
    nextCart = removeItem(state.cart, productId);
    message = `${cartItem.title} удалён из корзины`;
  } else {
    return;
  }

  commitCart(nextCart, message);
}

// ПЕРЕНОС из 3.6: без изменений.
function handlePromoSubmit(event) {
  event.preventDefault();

  const formData = new FormData(ui.promoForm);
  const values = Object.fromEntries(formData);
  const nextCart = applyPromoCode(state.cart, values.promoCode);

  if (nextCart.promoCode) {
    commitCart(nextCart, `Промокод ${nextCart.promoCode} применён`);
    ui.promoMessage.textContent = `Промокод ${nextCart.promoCode} применён.`;
    ui.promoMessage.dataset.state = "success";
    return;
  }

  commitCart(nextCart, "Промокод не найден");
  ui.promoMessage.textContent = "Промокод не найден.";
  ui.promoMessage.dataset.state = "error";
}

// ПЕРЕНОС из 3.6: без изменений.
function handleClearCart() {
  const nextCart = {
    items: [],
    promoCode: null,
  };

  ui.promoForm.reset();
  ui.promoMessage.textContent = "";
  delete ui.promoMessage.dataset.state;
  commitCart(nextCart, "Корзина очищена");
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

  state = {
    ...state,
    route,
  };

  if (route.name === "catalog") {
    productRequestController?.abort();
    productRequestController = null;

    const filters = readFiltersFromUrl(route.url, availableCategories);
    state = {
      ...state,
      filters,
      catalogReturnUrl: `${route.url.pathname}${route.url.search}`,
    };
    syncFilterControls(filters);
    renderApp();
    loadCatalog({ mode: "replace" });
  } else if (route.name === "product") {
    catalogRequestController?.abort();
    catalogRequestController = null;

    const productId = route.params.productId;
    const fromCatalog = history.state?.fromCatalog;

    state = {
      ...state,
      catalogReturnUrl:
        typeof fromCatalog === "string" && fromCatalog.startsWith("/catalog")
          ? fromCatalog
          : state.catalogReturnUrl,
      product: {
        status: "idle",
        productId,
        data: null,
        error: null,
        requestPath: `/api/products/${productId}`,
      },
    };
    renderApp();
    loadProductDetails(productId);
  } else {
    catalogRequestController?.abort();
    catalogRequestController = null;
    productRequestController?.abort();
    productRequestController = null;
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
  if (!(event.target instanceof Element)) {
    return;
  }

  const anchor = event.target.closest("a[data-link]");

  if (!anchor || !shouldHandleNavigation(event, anchor)) {
    return;
  }

  event.preventDefault();

  const targetUrl = new URL(anchor.href, window.location.href);
  const nextRoute = matchRoute(targetUrl);
  const historyState =
    state.route.name === "catalog" && nextRoute.name === "product"
      ? {
          fromCatalog: `${window.location.pathname}${window.location.search}`,
        }
      : null;

  navigate(`${targetUrl.pathname}${targetUrl.search}`, {
    state: historyState,
  });
  activateRoute({ focus: true });
}

function handlePopState() {
  // TODO: прочитайте новый window.location и восстановите экран.
  activateRoute({ focus: true });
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
ui.grid.addEventListener("click", handleCatalogClick);
ui.cartList.addEventListener("click", handleCartClick);
ui.promoForm.addEventListener("submit", handlePromoSubmit);
ui.clearCart.addEventListener("click", handleClearCart);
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
