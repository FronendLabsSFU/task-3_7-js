function createRoute(name, url, params = {}) {
  return {
    name,
    params,
    url,
  };
}

export function matchRoute(input) {
  const url = input instanceof URL
    ? input
    : new URL(input, window.location.origin);
  const pathname = url.pathname.replace(/\/+$/, "") || "/";

  // Готовый пример одного статического маршрута.
  if (pathname === "/" || pathname === "/catalog") {
    return createRoute("catalog", url);
  }

  // TODO:
  // 1. распознайте /catalog/:productId;
  // 2. извлеките положительный целочисленный productId;
  // 3. распознайте /cart;
  // 4. для остальных pathname верните not-found.
  const productMatch = pathname.match(/^\/catalog\/([1-9]\d*)$/);

  if (productMatch) {
    return createRoute("product", url, {
      productId: Number(productMatch[1]),
    });
  }

  if (pathname === "/cart") {
    return createRoute("cart", url);
  }

  return createRoute("not-found", url);
}

export function shouldHandleNavigation(event, anchor) {
  // TODO: верните true только для обычного клика по внутренней ссылке
  // с атрибутом data-link. Не ломайте Ctrl/Cmd+Click, target="_blank"
  // и ссылки с download.
  if (!(anchor instanceof HTMLAnchorElement) || !anchor.hasAttribute("data-link")) {
    return false;
  }

  if (event.defaultPrevented) {
    return false;
  }

  if (event.button !== 0) {
    return false;
  }

  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return false;
  }

  if (anchor.target && anchor.target !== "_self") {
    return false;
  }

  if (anchor.hasAttribute("download")) {
    return false;
  }

  const targetUrl = new URL(anchor.href, window.location.href);

  return targetUrl.origin === window.location.origin;
}

export function navigate(to, { replace = false, state = null } = {}) {
  // TODO: создайте URL и вызовите history.pushState() либо
  // history.replaceState(). Помните: эти методы сами не вызывают popstate.
  const url = new URL(to, window.location.href);

  if (replace) {
    history.replaceState(state, "", url);
  } else {
    history.pushState(state, "", url);
  }

  return url;
}
