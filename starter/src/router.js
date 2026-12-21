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
  console.log("matchRoute(): неизвестный pathname", pathname);
  return createRoute("not-found", url);
}

export function shouldHandleNavigation(event, anchor) {
  // TODO: верните true только для обычного клика по внутренней ссылке
  // с атрибутом data-link. Не ломайте Ctrl/Cmd+Click, target="_blank"
  // и ссылки с download.
  console.log("shouldHandleNavigation():", {
    event,
    anchor,
  });
  return false;
}

export function navigate(to, { replace = false, state = null } = {}) {
  // TODO: создайте URL и вызовите history.pushState() либо
  // history.replaceState(). Помните: эти методы сами не вызывают popstate.
  console.log("navigate():", {
    to,
    replace,
    state,
  });

  return new URL(to, window.location.href);
}
