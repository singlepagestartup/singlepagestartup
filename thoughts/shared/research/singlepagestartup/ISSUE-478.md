---
date: 2026-12-11T23:31:04Z
researcher: flakecode
git_commit: dd65238c343f9d3f2b5c83f573723e33c26a6608
branch: main
repository: singlepagestartup
topic: "Готовность SPS к работе с агентами и скорость загрузки дочерних сайтов"
tags: [research, codebase, host, sitemap, mcp, file-storage, lighthouse]
status: complete
last_updated: 2026-12-12
last_updated_by: flakecode
---

# Research: Готовность SPS к работе с агентами и скорость загрузки дочерних сайтов

- **Date**: 12 декабря 2026, 02:21–02:29 МСК
- **Researcher**: flakecode
- **Git Commit**: dd65238c343f9d3f2b5c83f573723e33c26a6608
- **Branch**: main
- **Repository**: singlepagestartup

## Research Question

Почему после работ над SEO и MCP сайт получил 17/100 у Cloudflare, что задерживает загрузку главной и какие механизмы уже общие для дочерних проектов?

## Summary

Предыдущие изменения видны. Карта сайта содержит 216 адресов, у сервиса MCP доступны метаданные OAuth, а PageSpeed оценивает SEO главной в 100. Первый скан Cloudflare не смог получить карту сайта. В двух повторных проверках она прошла. Остальные причины низкой оценки воспроизводятся. Главный домен перенаправляет служебные адреса в языковой раздел и отдаёт HTML даже при явном запросе Markdown.

В обоих профилях PageSpeed крупнейший элемент первого экрана — оригинал PNG с отложенной загрузкой. Браузер также получает код административных вариантов и редактора. В октябре главная и страница Framework были двумя разными страницами. Теперь на главной размещён Framework.

## Detailed Findings

### Что получил сканер Cloudflare

[Исходный скан](https://isitagentready.com/singlepagestartup.com) от 02:21:03 МСК проверял страницу `/ru` после 308 с корня. Общие проверки шли на основном домене. Результат по ссылке может обновляться.

| Проверка                                          | Наблюдение                                                                                                                                                                                                 |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Общий результат                                   | Level 0, 17/100. Прошли синтаксис robots.txt и правила для ботов через общий User-agent. Discoverability 1/4, Content 0/1, Bot Access 1/2, API и инструменты 0/5.                                          |
| Sitemap                                           | В robots указана правильная ссылка. У двух обращений к ней сканер показал сетевую ошибку. Вся проверка заняла 10 000 мс. Ответы 404 относятся к запасным именам карты.                                     |
| Повтор через инструмент scan_site того же сервиса | В 02:28:02 для /ru получен Level 1, карта прошла за 442 мс. В 02:28:20 для корня также Level 1, карта прошла за 876 мс. Балл в ответах инструмента отсутствует. Для Level 2 сервис указал Content Signals. |
| Правила и ссылки                                  | В [robots.txt](https://singlepagestartup.com/robots.txt) нет предпочтений для search, ai-input и ai-train. На /ru нет заголовка Link для обнаружения сервисов. Сканер не нашёл записей DNS-AID.            |
| Формат страницы                                   | GET /ru с Accept: text/markdown и Cache-Control: no-cache вернул 200 text/html, x-nextjs-cache HIT. В Vary нет Accept. Сканер не нашёл инструментов WebMCP при загрузке.                                   |
| Каталоги                                          | Для четырёх адресов ниже прямой GET дал 308 на /ru/.well-known/…, затем 404 text/html. Изменение маршрутизации само по себе не создаёт документов.                                                         |
| Дополнительные проверки                           | В этом отчёте поиск для агентов, проверки аутентификации и коммерции помечены как необязательные. PageSpeed отдельно показал Agentic Browsing 2/2 и пять неприменимых проверок.                            |

Проверенные пути на основном домене — [каталог API](https://singlepagestartup.com/.well-known/api-catalog), [карточка MCP](https://singlepagestartup.com/.well-known/mcp/server-card.json), [индекс навыков](https://singlepagestartup.com/.well-known/agent-skills/index.json) и [каталог ARD](https://singlepagestartup.com/.well-known/ai-catalog.json). В Host не найдены обработчики этих документов. [RFC 9727](https://www.rfc-editor.org/rfc/rfc9727.html#section-2) разделяет адрес каталога и адреса самих API.

На домене MCP [описание защищённого ресурса](https://mcp.singlepagestartup.com/.well-known/oauth-protected-resource) и [сервер авторизации](https://mcp.singlepagestartup.com/.well-known/oauth-authorization-server) ответили 200 JSON. Карточка MCP там вернула 404. Анонимный GET https://api.singlepagestartup.com/openapi.json вернул 403. В репозитории есть отдельное приложение OpenAPI с YAML. Доступность метаданных OAuth не подтверждает работоспособность каждой операции MCP.

### Карта сайта

Три последовательных GET [sitemap.xml](https://singlepagestartup.com/sitemap.xml) дали 200 application/xml и 19 714 байт. Полное время составило 4,72, 0,31 и 0,38 с. XML разобран, по 108 loc для ru и en. Проверка не включала обход всех 216 страниц. Внешний кеш допускается на 60 с. Запросы не показывают, на каком участке возникла исходная задержка.

Обработчик Host динамический. До выбора части карты он получает полный список через Page SDK с no-store, исключает noindex, строит адреса для настроенных языков и сериализует части. API разворачивает маски, запрашивает коллекции и проверяет публичность записей. При недоступной коллекции проверяются конкретные публичные разрешения RBAC. Ошибка источника приводит к 503 с no-store и Retry-After 60. Объём работы зависит и от проверенных кандидатов, которые не попали в XML.

### PageSpeed Insights

[Мобильный отчёт](https://pagespeed.web.dev/analysis/https-singlepagestartup-com/1sd8p672djjjhm15u2i4ms?form_factor=mobile) и [компьютер](https://pagespeed.web.dev/analysis/https-singlepagestartup-com/1sd8p672djjjhm15u2i4ms?form_factor=desktop) от 02:21:54 МСК. Lighthouse 13.7.0, первая загрузка /ru. Для телефона эмулируются Moto G Power и медленная сеть 4G. Данных реальных посетителей в отчёте нет.

| Показатель                                     |   Телефон |  Компьютер |
| ---------------------------------------------- | --------: | ---------: |
| Performance                                    |        59 |         47 |
| Первый контент (FCP)                           |     1,5 с |      0,4 с |
| Крупнейший элемент (LCP)                       |    11,3 с |      5,6 с |
| Блокировка основного потока (TBT)              |    610 мс |     830 мс |
| Сдвиги макета (CLS)                            |     0,029 |      0,005 |
| Передано                                       | 7 353 КиБ | 13 339 КиБ |
| Оценка экономии на изображениях                | 4 830 КиБ | 10 988 КиБ |
| Оценка экономии при повторной загрузке из кеша | 5 262 КиБ | 11 248 КиБ |
| Неиспользуемый JavaScript                      | 1 207 КиБ |  1 208 КиБ |

В обоих профилях Accessibility 98, Best Practices 100, SEO 100. Оценки экономии пересекаются. Складывать их нельзя. Показатели одного лабораторного прогона не описывают распределение по посетителям.

**Изображения.** В исходном HTML есть [PNG первого экрана](https://api.singlepagestartup.com/public/file-storage/static/9580f27574334381.png) внутри cf-hero. Он весит 1 307 885 байт, размер 1254 × 1254 при оценке нужного размера на телефоне 651 × 651. В HTML стоит loading=lazy, нет srcset и fetchpriority. У исходного ответа нет Cache-Control, ETag или Last-Modified. На телефоне отчёт показывает четыре PNG и длинный JPEG, на компьютере — десять растровых изображений. Самый тяжёлый PNG на телефоне весит 1 547 КиБ и отличается от LCP. [Рекомендации по LCP](https://web.dev/articles/optimize-lcp#optimize_when_the_resource_is_discovered) отдельно рассматривают момент начала запроса и его длительность.

На сайте ID виджета начинается с 3608f1e8, связи — 329cf1fd, файла — cfe86d98. В дампе это 2c332454, d4a18c89 и 688a9e0f. Совпадают вариант content-hero, якорь cf-hero, путь файла и SHA-256 исходного PNG в Studio и на сайте — `2d3a194116fa5fd0abb4eabbdbd4780a8d886c5fd305a8a8ff18eca13796aacc`. У стандартной истории Studio другая иллюстрация.

**JavaScript.** На телефоне 1,7 с исполнения JS. Файл [1885](https://singlepagestartup.com/_next/static/chunks/1885-e3726b368f5051ad.js?dpl=a46fb644e3ca6e7c182c2be373140c8979270bae) занял 866,4 КиБ и 1 211 мс CPU, [6922](https://singlepagestartup.com/_next/static/chunks/6922-86ffa1187ad59665.js?dpl=a46fb644e3ca6e7c182c2be373140c8979270bae) — 424,3 КиБ и 165 мс CPU. Первый содержит строки ProseMirror и TipTap, второй — admin-table, admin-v2-form и TipTap. Оба подключены в HTML. Присутствие строк не устанавливает стоимость отдельных модулей. Для Метрики отчёт показывает 80 мс CPU, для блокирующих CSS — оценку 300 мс экономии.

**Доступность.** H1 есть, область main отсутствует. Центральный слот Layout default выводит div. Некоторые виджеты уже создают main, например content-help-default. Мок публичного маршрута выводит собственный main.

### Где проходит граница между сайтом и MCP

В `tools/deployer/mcp.sh:72–90` сервису выделен свой домен. В `apps/mcp/http.ts:100–132` сервис обрабатывает запросы MCP. Основной сайт и MCP развёртываются отдельно. При повторной проверке [адрес каталога](https://singlepagestartup.com/.well-known/ai-catalog.json) перенаправил в языковой раздел с итоговым 404. [Адрес карточки рядом с MCP](https://mcp.singlepagestartup.com/mcp/server-card) вернул 404 JSON. [Черновик расширения MCP](https://github.com/modelcontextprotocol/ext-server-card/blob/main/docs/discovery.md) допускает ссылку из каталога одного домена на карточку другого. Путь карточки в исходном скане отличается от пути рядом с endpoint. В Host уже есть пример выдачи служебного документа без записи Page — `apps/host/app/robots.txt/route.ts`.

### Как из связей получается блок на главной

На [главной](https://singlepagestartup.com/ru#cf-start) в блоке «Три шага до запуска вашего проекта» видны шаги, документы и ссылки. В снимках данных путь от Page к кнопке «Зарегистрироваться» проходит через следующие записи.

| Участок                                                                                  | От чего зависит результат                                                                                                                                                              |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page → pages-to-layouts → Layout и pages-to-widgets → Host Widget                        | Layout определяет место вывода. Виджеты страницы выбираются по Page.                                                                                                                   |
| Host Widget → widgets-to-external-widgets → Website Builder Widget                       | Сохранённый экземпляр использует вариант `content-steps`.                                                                                                                              |
| Widget → widgets-to-features → Feature                                                   | Девять связанных Feature дают три шага, пять документов внутри второго шага и отдельный `copy-request`.                                                                                |
| Feature → features-to-buttons-arrays → ButtonsArray → buttons-arrays-to-buttons → Button | В первом шаге `step` ведёт к `actions-full` и затем к `action`. У третьего шага есть ссылка на GitHub. Главный Hero получает свои действия через `widgets-to-buttons-arrays` напрямую. |

В `libs/modules/website-builder/models/widget/frontend/component/src/lib/singlepage/content-steps/Component.tsx:13–95,136–162` запрос связей задаёт порядок по orderIndex и id. Компонент загружает Feature по списку ID, строит индекс и проходит по упорядоченным связям. Каждый step начинает группу, следующие документы попадают в её children. Принадлежность «Брифа» ко второму шагу следует из порядка и варианта. Отдельной ссылки от этого шага к документу для вывода здесь нет.

В `libs/modules/website-builder/relations/features-to-buttons-arrays/frontend/component/src/lib/singlepage/default/Component.tsx:14–44` связь выбирает конкретный ButtonsArray и передаёт сохранённый вариант. В `libs/modules/website-builder/models/feature/frontend/component/src/lib/singlepage/definition-card/Component.tsx:52–85` переданный children может полностью заменить сохранённые действия. Поэтому список достижимых записей и набор показанных ссылок различаются.

### Что видно в HTML и в браузере

В одном ответе /ru из 336 div было 27 временно скрытых фрагментов потоковой выдачи. В них находились H1, все семь H2 и 29 из 35 ссылок. После сборки страницы в браузере таких фрагментов осталось ноль, все восемь заголовков находились вне hidden. В ответах /ru/framework/modules, /ru/framework/services и /ru/ecommerce/products/framework-landing заголовки тоже оказались внутри таких фрагментов. Числа относятся к конкретным ответам. [React описывает вставку отложенных фрагментов](https://react.dev/reference/react-dom/server/renderToPipeableStream#streaming-more-content-as-it-loads) на месте временного содержимого. Простое исключение hidden из исходного HTML теряет текст, а порядок поступления фрагментов не задаёт их место в документе.

### Когда данные появляются только после выбора пользователя или чтения сессии

- **Форма.** В `libs/modules/rbac/models/widget/frontend/component/src/lib/singlepage/subject-me-crm-module-form-request-create/ClientComponent.tsx:17–108` клиент выбирает по связям конкретные Widget Website Builder и CRM и связанные формы. Вариант Website Builder `content-form/Component.tsx:5–36` выводит текст и слот. В `libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/me/crm-module/form/request-create/ClientComponent.tsx:8–25` операция зависит от текущего Subject.
- **Товар.** На [странице «Лендинг»](https://singlepagestartup.com/ru/ecommerce/products/framework-landing) в исходном описании есть «100 USD», а в области цены — «Рассчитываем…». Host передаёт slug из URL в связанный RBAC Widget. В `libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/ecommerce-module/order/create-default/ProductWithOfferPrice.tsx:8–31` выбран клиентский режим Store. У Store существует и серверный читатель `libs/modules/ecommerce/models/store/frontend/component/src/lib/singlepage/product-price-default/server.tsx:10–55`. Расчёт зависит от предложения stores-to-products, количества и валюты. Сервис в `libs/modules/ecommerce/relations/stores-to-products/backend/app/api/src/lib/service/singlepage/quote/index.ts:428–429,720–729` учитывает резервы. Сумма из описания не подтверждает результат расчёта или остаток.
- **Оплата.** Под `libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/` читатель `me/ecommerce-module/order/detail/customer-default/client.tsx:10–40` загружает заказ текущего пользователя. В `ecommerce-module/order/checkout-default/ClientComponent.tsx:131–175` ссылка на оплату приходит из выставленного счёта.

### Что происходит с изображением

В `libs/modules/file-storage/models/file/backend/app/api/src/lib/controller/singlepage/` обработчики create, create-from-url и update передают исходное содержимое провайдеру. Вариант хранения выбирает установка. При замене бинарного содержимого `update/index.ts:25–47,78–87` сохраняет ID File, меняет объект и удаляет прежний. Связи с File продолжают ссылаться на тот же ID. У файла один исходный URL. Автоматического набора размеров в этом пути нет.

Место показа зависит от варианта. Например, у `libs/modules/website-builder/models/feature/frontend/component/src/lib/singlepage/preview-scroll/Component.tsx:8–62` ширина ограничена 340 пикселями. В одном окне браузера на главной иллюстрация Hero заняла 358 CSS-пикселей при исходной ширине 1254. У обоих мест есть общий путь через File. В конфигурации Host отключение оптимизатора распространяется и на серверную сборку, и на статический экспорт.

Пробное кодирование через cwebp 1.6.0 на том же изображении, что и в отчёте. Исходник в Studio — `apps/studio/workspace/assets/singlepage/generated/framework-acquisition-v2/hero.png`. Выходные файлы не сохранялись.

| Формат          | Ширина, px |      Байт |
| --------------- | ---------: | --------: |
| PNG             |       1254 | 1 307 885 |
| WebP без потерь |       1254 |   705 666 |
| WebP q80        |       1254 |    46 502 |
| WebP q80        |        960 |    30 836 |
| WebP q80        |        768 |    25 374 |
| WebP q80        |        640 |    20 608 |

Девять локальных PNG по именам из компьютерного отчёта весят 11 050 097 байт. При одинаковой пробной ширине 768 px и q80 получилось 165 148 байт. Для длинного JPEG 1020 × 5725 результат при ширине 640 составил 105 904 байта вместо 385 901. Это сравнение объёма кодирования. Условия показа, читаемость мелких деталей, время преобразования под нагрузкой и LCP после изменения не проверялись.

В `libs/modules/file-storage/models/file/frontend/component/src/lib/singlepage/default/ClientComponent.tsx:8–21` есть отдельный путь с авторизацией. В `libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/protected-file.ts:12` ответ закрытого файла имеет private, no-store. В `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/work/utils.ts:116–149` уже создаётся специальное превью заказа с водяным знаком. [Стандартный загрузчик Next Image](https://nextjs.org/docs/app/api-reference/components/image#src) не пересылает заголовки авторизации к источнику.

### Почему редактор и административная панель видны в графе импортов

В `apps/host/src/components/admin/ClientComponent.tsx:6–71` Dashboard импортируется статически. Проверка роли выполняется перед его рендером. В `apps/host/src/components/admin/assets/Dashboard.tsx:6–24` импорты административных компонентов 14 модулей находятся выше выбора текущего раздела.

Есть отдельный путь через текст. В `libs/modules/website-builder/models/widget/frontend/component/src/lib/singlepage/content-hero/Component.tsx:1–2,34–55` подзаголовок выводится через прямой импорт TipTapContent, а описание через TipTap. В `libs/shared/ui/shadcn/src/lib/tiptap/index.tsx:1–23,464–479` модуль импортирует редактор и только во время выполнения выбирает TipTapContent, если в свойствах нет editable. В `libs/shared/ui/shadcn/src/lib/tiptap/content.tsx:1–18` сам просмотрщик использует только тип из @tiptap/core и имеет собственную клиентскую интерактивность. По этим импортам нельзя разделить измеренные байты между редактором, админкой и другими потребителями.

### Проверка существующих тестов

На Node 24.15.0 с флагом `--experimental-vm-modules` из `nx.json:79` прошли 117 тестов в 11 наборах. Website Builder — 4 теста Hero и шагов, RBAC — 3 теста композиции формы и товара, Ecommerce — 92 теста представления цены, серверного и клиентского чтения и расчёта, File Storage — 18 тестов сервиса, обновления и закрытого содержимого. Тест шагов возвращает Feature в обратном порядке и проверяет вложенность по связям. Это локальные проверки с подменами зависимостей. Запросы на оформление, оплату и отправку форм не выполнялись.

## Code References

| Место                                                                                                                                                                                                                                                                  | Что контролирует                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/host/proxy.ts:4–45`, `apps/host/app/robots.txt/route.ts:3–13`                                                                                                                                                                                                    | Локализация, перенос /framework, исключения и текст robots.                                                                                                                         |
| `apps/host/app/sitemap.xml/route.ts:11–68`, `libs/modules/host/models/page/sdk/server/src/lib/singlepage/actions/urls.ts:13–32`                                                                                                                                        | Получение URL и выдача XML. Тесты в `apps/host/app/sitemap.xml/route.spec.ts` подменяют SDK.                                                                                        |
| `libs/modules/host/models/page/backend/app/api/src/lib/service/singlepage/index.ts:135–250` и `routing/index.ts:103–135,172–274` в той же папке                                                                                                                        | Приоритет масок, постраничное чтение и проверки доступа.                                                                                                                            |
| `apps/mcp/http.ts:100–132`, `apps/mcp/lib/oauth.ts:584–610`, `apps/openapi/app.ts:57–75`                                                                                                                                                                               | Отдельные сервисы MCP, OAuth и документации.                                                                                                                                        |
| `libs/modules/website-builder/models/widget/frontend/component/src/lib/singlepage/content-hero/Component.tsx:95–125` и `libs/modules/website-builder/relations/widgets-to-file-storage-module-files/frontend/component/src/lib/singlepage/default/Component.tsx:14–42` | Выбор связей по widgetId, порядок, выбор сохранённого варианта File по точному ID. Тест Hero подменяет связь.                                                                       |
| `libs/modules/file-storage/models/file/frontend/component/src/lib/singlepage/default/Component.tsx:8–19,59–80`, `apps/host/next.config.js:49–69`                                                                                                                       | File передаёт sizes=100vw, но глобальная [настройка unoptimized](https://nextjs.org/docs/app/api-reference/components/image#unoptimized) оставляет прямой URL без вариантов ширины. |
| `apps/api/app.ts:113–128`, `libs/modules/file-storage/models/file/backend/app/api/src/lib/controller/singlepage/public-asset/index.ts:8–18`                                                                                                                            | Публичный GET/HEAD смонтирован до общего кеша API. Для 404 задан private, no-store.                                                                                                 |
| `apps/host/app/[language]/[[...url]]/page.tsx:8,33–47`, `apps/host/src/components/admin/ClientComponent.tsx:6–71`, `apps/host/src/components/admin/assets/Dashboard.tsx:6–19`                                                                                          | Публичный маршрут с ISR 3600 монтирует Admin. Dashboard статически импортирует 14 модулей. Проверка роли управляет показом панели.                                                  |
| `libs/modules/host/models/layout/frontend/component/src/lib/singlepage/default/Component.tsx:56–68`, `libs/modules/website-builder/models/widget/frontend/component/src/lib/singlepage/content-help-default/Component.tsx:13`                                          | Разное владение основной областью.                                                                                                                                                  |

## Architecture Documentation

В HTML релиз `a46fb644e3ca6e7c182c2be373140c8979270bae`. В Git между ним и HEAD нет изменений в apps/host, apps/mcp и модулях Host, File Storage, Website Builder. Зависимости и рабочие изменения отличаются. Идентичность сборок не проверялась.

Общие реестры File и Widget объединяют singlepage и startup в `frontend/component/src/lib/variants.ts:1–7`. Одноимённые варианты Startup имеют приоритет. Домены задаёт установка, языки объединяет `libs/shared/configuration/src/lib/internationalization/index.ts:3–27`. Вариант хранения может быть local, S3 или Blob. Данные и права определяет проект. При переносе записей стандартный seed связи сопоставляет концы по данным установки. Studio не участвует в рабочей выдаче. См. `libs/modules/file-storage/README.md:60–94`, `apps/studio/README.md:52–66` и `.agents/contracts/engineering/downstream-migrations.md`.

## Historical Context (from thoughts/)

[Проверка #380](ISSUE-380-completion-review.md) фиксирует 136 адресов, проверку скрытых страниц, SEO и семь WebP для социальных обложек Metadata. В ней мобильный LCP главной составлял 1,33 с, а /ru/framework — 21,79 с. [Задача #442](../../plans/singlepagestartup/ISSUE-442.md) перенесла Framework на главную. Сейчас /ru/framework отвечает 308 на /ru. Изменились и содержимое, и профиль замера. Сравнение двух цифр для /ru не доказывает регрессию одного и того же экрана.

## Related Research

[Отчёт 0.0.330](ISSUE-380-production-review.md) уже отмечал объём клиентского кода и LCP Framework. [Текущая задача](https://github.com/singlepagestartup/singlepagestartup/issues/478) охватывает также протоколы обнаружения на основном домене.

## Open Questions

У исходной сетевой ошибки нет серверной трассировки. Точная стоимость холодного перечисления Page, распределение байтов между импортами и полевые метрики посетителей неизвестны. В проверку не входили изменение данных, проверка платёжных операций, сборка и выпуск.
