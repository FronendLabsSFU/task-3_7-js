# Дополнительное развитие: современная навигация

> Необязательная часть. Сначала должна полностью работать основная версия на History API: четыре маршрута, Back/Forward, прямое открытие, фокус.
>
> Расширение выполняется в копии проекта или после сдачи.

Четыре ступени независимы: можно выполнить одну, любые две или только прочитать. У всех один принцип:

```text
вы уже решили проблему обычными средствами
→ понимаете механизм
→ теперь видно, какую именно часть вашего кода берёт на себя новый API
```

Перед использованием каждого API проверяется поддержка браузерами на MDN.

## Ступень 1. `URLPattern` вместо regex

### Какую проблему решает

В `matchRoute()` маршрут товара распознаётся регулярным выражением. Для одного динамического маршрута это прозрачно. Для десяти — набор regex трудно читать и согласовывать между собой.

`URLPattern` описывает маршрут в том же синтаксисе, что и роутеры фреймворков:

```js
const productPattern = new URLPattern({ pathname: "/catalog/:productId" });

const match = productPattern.exec(url);
console.log(match?.pathname.groups);
```

### Что сделать

Regex в `matchRoute()` заменяется на pattern. Поведение должно остаться прежним — включая то, что `/catalog/abc`, `/catalog/0` и `/catalog/-1` являются `not-found`, а не товаром.

### На что обратить внимание

- `:productId` совпадёт и с `abc`. Ограничение «только положительное целое» нужно сохранить: в самом pattern (`:productId(\\d+)`) или проверкой после `exec()`. Стоит сравнить, что читается лучше.
- `groups.productId` — строка. Преобразование в число по-прежнему выполняется в собственном коде.
- Остальной код не меняется: `matchRoute()` возвращает тот же объект route. Это следствие того, что распознавание маршрута изолировано в одной функции.
- Следует продумать fallback на прежний regex, если `URLPattern` в браузере отсутствует.

## Ступень 2. View Transitions поверх работающей навигации

### Какую проблему решает

После смены маршрута старый экран мгновенно заменяется новым. View Transitions добавляет визуальную связь между двумя состояниями DOM: браузер делает снимок «до», код меняет DOM, браузер анимирует переход к «после».

### Что сделать

Смена экрана оборачивается в переход. Это progressive enhancement — без поддержки API навигация работает как раньше:

```js
function showRoute() {
  activateRoute({ focus: true });
}

if (document.startViewTransition) {
  document.startViewTransition(showRoute);
} else {
  showRoute();
}
```

Минимальный переход (cross-fade) появится без единой строки CSS. Дальше можно настроить `::view-transition-old(root)` и `::view-transition-new(root)`.

### Ограничения

Анимация не должна:

- менять URL, выбирать маршрут или загружать данные — она оборачивает уже готовое изменение DOM;
- быть условием навигации: ошибка в переходе не должна оставить пользователя на старом экране;
- ломать фокус: после перехода он по-прежнему на заголовке нового экрана;
- игнорировать `prefers-reduced-motion`.

### Вопросы для размышления

- Callback `startViewTransition()` должен синхронно (или через Promise) привести DOM в новое состояние. Товар загружается асинхронно уже после этого. Какое состояние экрана товара попадёт в снимок «после» — и приемлемо ли это?
- Нужен ли переход для Back/Forward? Для первой загрузки страницы?

## Ступень 3. Navigation API: какую часть собственного кода он берёт на себя

Эта ступень в первую очередь для чтения и сравнения. Эксперимент — только в отдельной копии проекта.

### Какую проблему решает

Ниже перечислено то, что в основной работе организовано вручную:

```text
handleDocumentClick()      перехват клика по ссылке
shouldHandleNavigation()   какие клики нельзя перехватывать
navigate()                 pushState / replaceState
handlePopState()           Back и Forward — отдельным путём
activateRoute()            явный вызов после pushState, потому что
                           pushState не создаёт событие
productRequestController   отмена запроса при уходе с экрана
```

Это пять разных механизмов для одного понятия — «произошла навигация». Navigation API даёт одно событие для всех её источников:

```js
navigation.addEventListener("navigate", (event) => {
  console.log(event.navigationType, event.destination.url, event);

  if (!event.canIntercept || event.hashChange || event.downloadRequest) {
    return;
  }

  event.intercept({
    async handler() {
      // показать экран для event.destination.url
    },
  });
});
```

### Сопоставление с собственным кодом

| Собственный код | Navigation API |
| --- | --- |
| listener `click` на `document` + `closest("a[data-link]")` | событие `navigate` возникает само — для ссылок, форм, Back/Forward и программной навигации |
| `shouldHandleNavigation()`: модификаторы, `target`, `download`, чужой origin | `event.canIntercept`, `event.downloadRequest`; клик с Ctrl/Cmd открывает новую вкладку и не создаёт `navigate` в текущей |
| `history.pushState()` в `navigate()` | URL обновляет сам браузер при `intercept()`; программно — `navigation.navigate(url)` |
| `handlePopState()` | тот же обработчик, `event.navigationType === "traverse"` |
| явный `activateRoute()` после `pushState()` | не нужен: событие одно для всех источников |
| `productRequestController` и stale-guard | `event.signal` — браузер сам отменяет его, если началась следующая навигация |
| `focusRouteHeading()` | у `intercept()` есть управление фокусом (`focusReset`), но осмысленную цель фокуса по-прежнему выбирает разработчик |
| `window.scrollTo(0, 0)` в `focusRouteHeading()` и ручное восстановление позиции из ступени 4 | параметр `scroll` у `intercept()`: после перехода браузер сам прокручивает к началу или к фрагменту, а при `traverse` восстанавливает прежнюю позицию |

### Что остаётся в собственном коде

`matchRoute()`, state, render, загрузка товара, восстановление фильтров из query, серверный fallback для прямых URL. Navigation API организует lifecycle навигации, но не знает, что такое маршрут и экран конкретного приложения.

### Вопрос для размышления

Vue Router и React Router появились задолго до Navigation API и построены на History API — на том же, что и основная работа. Какие из строк таблицы теперь ожидаемо обнаружатся внутри framework-router?

## Ступень 4. Прокрутка: восстановление позиции при Back и Forward

### Какую проблему решает

На обычном сайте Back возвращает страницу в то место, где пользователь её оставил. В основной работе после Back каталог открывается с начала: `handlePopState()` вызывает `activateRoute({ focus: true })`, а `focusRouteHeading()` прокручивает к началу документа при любом переходе.

Браузер умеет восстанавливать позицию сам (`history.scrollRestoration = "auto"`), но делает это в момент `popstate`, когда SPA ещё не отрисовала экран: восстанавливать пока нечего. Поэтому роутеры отключают автоматику и хранят позицию сами.

Правило, которое реализуют Vue Router и React Router:

```text
новый переход (push)        → к началу документа
Back / Forward (traverse)   → на сохранённую позицию
```

### Что сделать

1. В `bootstrap()` отключить автоматическое восстановление:

```js
history.scrollRestoration = "manual";
```

2. Перед `history.pushState()` в `navigate()` сохранить позицию **текущей** записи — той страницы, с которой выполняется уход:

```js
history.replaceState(
  { ...history.state, scrollY: window.scrollY },
  "",
  window.location.href,
);
```

3. В `handlePopState()` после активации маршрута прочитать `history.state?.scrollY` и восстановить позицию через `window.scrollTo()`. Прокрутку к началу для этого перехода нужно пропустить — например, передать в `activateRoute()` отдельный флаг.

4. Для экранов товара и корзины позиция восстанавливается сразу после отрисовки. Для каталога — только после загрузки первой страницы, иначе документ ещё короткий и прокрутка ограничится его высотой. `loadCatalog()` асинхронная, её promise можно дождаться.

### Вопросы для размышления

- Почему позиция сохраняется в запись истории, а не в переменную модуля? Что произойдёт при перезагрузке страницы на экране товара и последующем Back?
- Пользователь догрузил три страницы каталога, открыл товар и нажал Back. Что восстановится, а что нет, и что нужно хранить дополнительно?
- `history.state` уже используется для `fromCatalog`. Почему при сохранении позиции важно не потерять это поле?

### Самопроверка ступени

- Back с экрана товара возвращает каталог в прежнее место, а не к началу.
- Новый переход по ссылке по-прежнему открывает экран с начала.
- Ссылка «Вернуться к каталогу» ведёт на прежние фильтры, как раньше.
- Перезагрузка на `/catalog/3` и последующий Back восстанавливают позицию каталога.

## Самопроверка

Для любой выполненной ступени самопроверка основной работы повторяется целиком:

- прямое открытие `/catalog/3`, `/cart`, `/catalog/999`, `/unknown`;
- Back и Forward через цепочку каталог → товар → корзина;
- клик с Ctrl/Cmd и средней кнопкой открывает новую вкладку;
- фокус после перехода находится на заголовке экрана;
- в Network нет document request при внутренних переходах;
- при отключённом новом API (проверяется ветка fallback) приложение работает как основная версия.

## Точечные ресурсы

- [URL Pattern API](https://developer.mozilla.org/en-US/docs/Web/API/URL_Pattern_API)
- [`URLPattern.exec()`](https://developer.mozilla.org/en-US/docs/Web/API/URLPattern/exec)
- [View Transition API](https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API)
- [`document.startViewTransition()`](https://developer.mozilla.org/en-US/docs/Web/API/Document/startViewTransition)
- [`prefers-reduced-motion`](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)
- [Navigation API](https://developer.mozilla.org/en-US/docs/Web/API/Navigation_API)
- [`NavigateEvent.intercept()`](https://developer.mozilla.org/en-US/docs/Web/API/NavigateEvent/intercept)
- [`History.scrollRestoration`](https://developer.mozilla.org/en-US/docs/Web/API/History/scrollRestoration)
- [`Window.scrollTo()`](https://developer.mozilla.org/en-US/docs/Web/API/Window/scrollTo)
- [`NavigateEvent.scroll()`](https://developer.mozilla.org/en-US/docs/Web/API/NavigateEvent/scroll)
- [Vue Router: Scroll Behavior](https://router.vuejs.org/guide/advanced/scroll-behavior.html)
