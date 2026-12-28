# Отчёт по лабораторной 3.7. DeskLab SPA

Этот файл объясняет маршрутизацию 3.7 и отвечает на вопросы защиты. Каталог, поиск, debounce, пагинация и корзина перенесены из 3.6. Новая часть — экраны и History API.

## Что нужно было сделать

Каталог из 3.6 стал маленьким SPA с экранами:

```text
/catalog             каталог
/catalog/:productId  карточка товара
/cart                корзина
остальное            Not Found
```

Нужно было:

1. менять URL без полной перезагрузки;
2. восстанавливать экран по Back/Forward;
3. открывать `/catalog/3` и `/cart` напрямую после reload;
4. оставить фильтры каталога в query string;
5. грузить товар отдельным запросом;
6. отменять ненужный запрос товара при смене маршрута;
7. сохранить корзину в state и `localStorage`;
8. обновлять `document.title` и фокус.

## Как запускать

```bash
cd starter
npm start
```

Открыть `http://127.0.0.1:4173/catalog`.

## Что прокликать

1. `/` сам заменяется на `/catalog`.
2. Каталог, поиск, фильтры и «Загрузить ещё» работают как в 3.6.
3. «Подробнее» меняет URL на `/catalog/1` без нового `index.html`. В Network появляется `/api/products/1`.
4. На карточке видны название, цена, описание, кнопка «Добавить в корзину».
5. «Корзина» в шапке открывает отдельный экран, товары не пропадают.
6. Back возвращает на товар, ещё один Back — в каталог с прежними фильтрами.
7. Прямой `/catalog/3` после вставки в адресную строку открывает мышь Pulse M8.
8. `/catalog/999` показывает «Такого товара нет», а не общую ошибку сети.
9. `/unknown` показывает общий 404.
10. Если открыть каталог с `?query=wireless` и нажать «Подробнее», ссылка «Вернуться к каталогу» ведёт на `/catalog?query=wireless`.

## Кто вызывает activateRoute

`activateRoute()` — координатор экрана. Её вызывают в четырёх местах:

1. `bootstrap()` после загрузки категорий и корзины — первый показ текущего URL.
2. `handleDocumentClick()` после внутреннего клика по ссылке. Это обязательно, потому что `history.pushState()` сам не создаёт событие `popstate`.
3. `handlePopState()` при Back/Forward. Здесь URL уже изменил браузер, повторно писать историю нельзя.
4. Косвенно первый заход на `/` : `bootstrap()` сначала делает `navigate("/catalog", { replace: true })`, затем `activateRoute()`.

Сама `activateRoute()` каждый раз заново читает `window.location`, вызывает `matchRoute()` и решает, какой экран открыть и какой запрос запустить.

## Что такое проверка устаревшего запроса и SPA fallback

На защите это могут назвать по-разному. В этой работе есть две разные проверки.

### 1. Проверка устаревшего / «лишнего» ответа

Это тот же stale request guard, что в 3.5 и 3.6. После `await` код убеждается, что ответ ещё нужен:

```js
if (productRequestController !== controller) {
  return;
}

if (state.route.name !== "product" || state.route.params.productId !== productId) {
  return;
}
```

Если пользователь открыл товар и сразу ушёл в корзину, поздний ответ `/api/products/:id` не должен снова показать экран товара. Дополнительно при уходе с маршрута `activateRoute()` вызывает `productRequestController?.abort()`.

### 2. SPA fallback на сервере

Физического файла `/catalog/3` нет. Если вставить этот адрес в строку браузера, сервер всё равно должен вернуть `index.html`. Это и есть SPA fallback. После этого JavaScript читает `pathname`, `matchRoute()` понимает, что это товар 3, и уже клиент загружает данные.

Поэтому в HTML стоят абсолютные пути:

```html
<link rel="stylesheet" href="/css/base.css" />
<script type="module" src="/src/app.js"></script>
```

Если написать `./src/app.js`, при открытии `/catalog/3` браузер мог бы запросить `/catalog/src/app.js`.

## Как меняются экраны

Все четыре экрана уже лежат в `index.html`:

- `#screen-catalog`
- `#screen-product`
- `#screen-cart`
- `#screen-not-found`

Приложение не подгружает новый HTML. `renderRoute()` просто прячет лишние секции:

```js
Object.entries(ui.screens).forEach(([name, screen]) => {
  screen.hidden = name !== route.name;
});
```

Дальше `render(state)` обновляет содержимое видимого экрана, а `renderApp()` ещё ставит `document.title`. После перехода `focusRouteHeading()` ставит фокус на заголовок экрана и прокручивает страницу наверх.

Цепочка такая:

```text
клик / Back / прямое открытие
→ URL
→ matchRoute()
→ state.route
→ renderRoute() показывает один screen
→ если нужны данные, loadCatalog() или loadProductDetails()
→ повторный render
```

## Какие template и экраны добавились по сравнению с 3.2

В 3.2 был один экран каталога и `#product-card-template`. Корзина появилась в 3.3, URL и storage — в 3.4, сеть — в 3.5/3.6.

В 3.7 относительно раннего каталога 3.2 добавилось:

1. Отдельные screen-контейнеры товара, корзины и 404. В 3.2 корзины и страницы товара не было.
2. В карточке каталога появились ссылки:
   - название стало `<a data-field="details-link" data-link>`;
   - кнопка «Подробнее» `<a data-field="details-button" data-link>`.
3. Готовая разметка карточки товара: `#product-content` с полями `product-title`, `product-price`, `product-description` и кнопкой `#product-add-to-cart`.
4. Состояния товара: loading, error, not-found.
5. Шапка с настоящими ссылками `/catalog` и `/cart`.

Шаблон карточки каталога по-прежнему один: `#product-card-template`. Страница товара этот шаблон не клонирует.

## Как заполняются данные после «Подробнее»: template или программно

Карточка в каталоге заполняется через template: `createProductCard()` клонирует `#product-card-template` и проставляет ссылки.

Страница товара после «Подробнее» заполняется **программно**, без нового template. Готовая функция `renderProduct()` в `render.js` берёт уже существующие узлы экрана `#screen-product` и пишет в них данные из `state.product.data`:

```js
ui.productTitle.textContent = product.title;
ui.productDescription.textContent = product.description;
ui.productPrice.textContent = formatMoney(product.price);
ui.productRequestPath.textContent = productState.requestPath;
```

Полный путь такой:

1. В каталоге `createProductCard()` ставит ссылкам `href = /catalog/${product.id}`.
2. Клик перехватывает `handleDocumentClick()`.
3. `navigate()` пишет URL, `activateRoute()` открывает product screen.
4. `loadProductDetails(productId)` делает `GET /api/products/:id`.
5. Успешный ответ кладётся в `state.product.data`.
6. `renderApp()` вызывает `renderProduct()`, и та программно заполняет карточку.

Показать на защите:

- заполнение ссылок в каталоге — `createProductCard()` в `src/render.js`;
- загрузка товара — `loadProductDetails()` в `src/app.js`;
- заполнение большой карточки — `renderProduct()` в `src/render.js`.

## router.js

### matchRoute

Сначала pathname нормализуется: хвостовые слэши убираются. Дальше:

- `/` и `/catalog` → `catalog`;
- `/catalog/3` → `product` с `params.productId = 3`;
- `/cart` → `cart`;
- иначе → `not-found`.

Товар распознаётся регуляркой:

```js
pathname.match(/^\/catalog\/([1-9]\d*)$/)
```

Поэтому `/catalog/0`, `/catalog/-1` и `/catalog/abc` не считаются карточкой товара.

### shouldHandleNavigation

SPA перехватывает только обычный левый клик по внутренней ссылке с `data-link`. Функция возвращает `false`, если:

- клик не основной кнопкой;
- зажат Ctrl/Cmd/Shift/Alt;
- у ссылки другой `target`;
- есть `download`;
- origin чужой.

Иначе сломаются «открыть в новой вкладке» и обычные внешние ссылки.

### navigate

`navigate()` только пишет URL:

```js
history.pushState(state, "", url);
// или
history.replaceState(state, "", url);
```

Она не рисует экран и не делает запрос. Поэтому после неё всегда нужен явный `activateRoute()`.

`replace: true` используется при заходе на `/`: адрес становится `/catalog`, но Back не возвращает на `/`.

## activateRoute по маршрутам

Для `catalog`:

- отменяется запрос товара;
- читаются фильтры из URL;
- синхронизируется форма;
- запоминается адрес каталога;
- запускается `loadCatalog({ mode: "replace" })`.

Для `product`:

- отменяется запрос каталога;
- из маршрута берётся `productId`;
- `state.product` сбрасывается в `idle`;
- если в `history.state` есть `fromCatalog`, он становится адресом кнопки «Вернуться»;
- вызывается `loadProductDetails(productId)`.

Для `cart` и `not-found`:

- отменяются ненужные запросы каталога и товара;
- новый HTTP-запрос не нужен;
- `renderApp()` показывает уже готовый экран. Корзина берётся из state.

## handleDocumentClick и handlePopState

`handleDocumentClick()`:

1. находит `a[data-link]` через `closest()`;
2. проверяет `shouldHandleNavigation()`;
3. делает `preventDefault()`;
4. если переход из каталога на товар, кладёт в history `{ fromCatalog: "/catalog?query=..." }`;
5. вызывает `navigate()`;
6. вызывает `activateRoute({ focus: true })`.

`handlePopState()` из 3.6 сюда не переносился. Теперь Back меняет не только фильтры, но и экран, поэтому обработчик просто вызывает `activateRoute({ focus: true })`. Внутри `popstate` нельзя делать новый `pushState()`.

`handlePopState()` из 3.6 здесь не нужен ещё и потому, что фильтры каталога заново читает сама ветка `catalog` внутри `activateRoute()`.

## loadProductDetails

Жизненный цикл тот же, что у подробностей события в 3.5:

```text
abort предыдущего
→ новый AbortController
→ status = loading
→ await getProductById()
→ проверка актуальности
→ success / not-found / error
→ finally очищает controller
```

HTTP 404 — отдельное состояние `not-found`, не общий `error`. Для `/catalog/999` сервер отвечает `{ message: "Товар не найден." }` со статусом 404, и код проверяет:

```js
error instanceof ApiError && error.status === 404
```

Кнопка «Повторить» на экране товара снова вызывает `loadProductDetails(state.route.params.productId)`.

## Что изменилось при переносе из 3.6

- `loadCatalog()` вместо `render(state)` вызывает `renderApp()`.
- `commitCart()` тоже вызывает `renderApp()`.
- `handlePopState()` написан заново.
- В `createProductCard()` вместо текста названия заполняются две ссылки на `/catalog/:id`.
- Появились `state.route`, `state.product`, `state.catalogReturnUrl` и `productRequestController`.

## Короткий ответ на устный вопрос

`activateRoute()` вызывают bootstrap, клик по внутренней ссылке и popstate. Экраны не пересоздаются: `renderRoute()` скрывает все `section`, кроме текущего. По сравнению с 3.2 появились экраны товара, корзины и 404, а в карточке каталога — ссылки «Подробнее». Каталожная карточка заполняется клонированием template, страница товара — программно функцией `renderProduct()`. SPA fallback на сервере отдаёт `index.html` для `/catalog/3`, а проверка устаревшего запроса не даёт позднему ответу товара открыться поверх уже другого экрана.
