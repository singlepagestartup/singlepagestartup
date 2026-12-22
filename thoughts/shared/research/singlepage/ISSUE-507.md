---
date: 2026-12-18T17:50:00+03:00
researcher: flakecode
git_commit: 626b92337cccca499da5d23e9db03f05c7fe6847
branch: codex/issue-299
repository: singlepagestartup
topic: "Публикация страниц SPS, IndexNow и API поисковых систем"
tags: [research, host, indexing, admin-v2, deployment]
status: complete
last_updated: 2026-12-19
---

# Когда поисковику можно сообщить о странице SPS

**Вопрос исследования.** Как в SPS определить момент публикации статьи, созданной локально или в рабочей админке, где оператор может проверить изменения и что доступно через API поисковиков?

**Вывод.** У статьи два пути на сайт. Оба сходятся в публичной странице Host. При импорте обработчик формы статьи не вызывается, а у уже работающего сайта между сохранением данных и обновлением страницы есть кеши. Список URL в карте помогает найти новые адреса. Для правки текста по старому адресу нужна отдельная проверка содержимого.

[План внедрения и сценарии приёмки](../../plans/singlepage/ISSUE-507.md) отделены от описания текущего кода. Срез сделан в `626b92337c`, базовая ветка `main` на момент проверки — `b325ce9ec9`.

## Что уже сделано и что ещё открыто

- [#380](https://github.com/singlepagestartup/singlepagestartup/issues/380) и [исследование SEO](https://github.com/singlepagestartup/singlepagestartup/blob/b2330c3c3ead401ff6edec0d31093712d3dcf5bd/thoughts/shared/research/singlepage/ISSUE-380.md) описывают метаданные, канонические URL и индексируемость Host. [Проверка сайта](https://github.com/singlepagestartup/singlepagestartup/blob/b2330c3c3ead401ff6edec0d31093712d3dcf5bd/thoughts/shared/research/singlepage/ISSUE-380-production-review.md) отделяет доступность страницы от её присутствия в поиске.
- [#504](https://github.com/singlepagestartup/singlepagestartup/issues/504) и [план DNS](../../plans/singlepage/ISSUE-504.md) охватывают подтверждение прав. В этой ветке [host.sh](../../../../tools/deployer/host.sh#L45-L66) и [webmaster_dns.py](../../../../tools/deployer/cloudflare/webmaster_dns.py#L145-L243) сверяют DNS, ссылку в robots.txt и корневой элемент XML. Плейбук не видит статус карты в кабинетах. При пустых парах проверка пропускается.
- [#507](https://github.com/singlepagestartup/singlepagestartup/issues/507) при создании охватывала только публикацию ключа. Задача предусматривает ключ Ahrefs, его передачу в Host во время запуска и выдачу `/<ключ>.txt`. В ней отправитель — Ahrefs. Владелец расширил задачу ручной отправкой из SPS и проверкой записей DNS. В [прокси](../../../../apps/host/proxy.ts#L78-L128) обычный путь без языка переходит на локализованный адрес с 308. [Фильтр вызова прокси](../../../../apps/host/proxy.ts#L155-L159) исключает в том числе префиксы `api` и `robots`. Ключ, который начинается с одного из таких префиксов, требует отдельного теста.

## Как статья попадает на сайт

| Шаг                            | Что происходит в этой ревизии                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Наблюдаемое следствие                                                                                                                                                                                                                 |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Редактор работает локально     | [Blog Article](../../../../libs/modules/blog/models/article/backend/app/api/src/lib/configuration.ts#L20-L47) включает JSON dump и seed, сопоставляет по `slug`. [Выгрузка](../../../../apps/api/src/db/dump.ts#L41-L44) и [связи](../../../../apps/api/src/db/dump.ts#L111-L114) попадают в снимки. [Образ](../../../../Dockerfile#L38) содержит файлы проекта.                                                                                                                    | Локальная запись попадёт на сервер, только если нужные снимки и связи вошли в поставку и были применены.                                                                                                                              |
| Запускается API                | [start.sh](../../../../start.sh#L5-L13) и [migrate.sh](../../../../migrate.sh#L29-L31) выполняют подготовку БД. [Seed моделей](../../../../apps/api/src/db/seed.ts#L93-L103) предшествует [seed связей](../../../../apps/api/src/db/seed.ts#L263-L273). [Репозиторий](../../../../libs/shared/backend/api/src/lib/repository/database/index.ts#L759-L878) обрабатывает строки из снимка, сохраняет более свежие данные сервера и может выдать другой ID.                            | Повторный импорт и равные даты допускают запись без пользовательского изменения. Пропущенный JSON не удаляет строку. После смены slug локально могут остаться оба адреса.                                                             |
| Редактор работает в production | [Форма Blog](../../../../libs/modules/blog/models/article/frontend/component/src/lib/singlepage/admin-v2/form/ClientComponent.tsx#L19-L96) сохраняет статью и отдельно редактирует связи. [Revalidation](../../../../libs/middlewares/src/lib/revalidation/index.ts#L84-L122) сообщает пути API после HTTP-записи. [Consistency](../../../../libs/providers/db/README.md#L65-L98) видит и прямые записи БД, включая импорт.                                                         | Источники сообщают об изменении данных. Один материал может влиять на страницу, списки, категории и навигацию. События очистки кеша могут повторяться.                                                                                |
| Обновляется Host               | [Полный деплой](../../../../tools/deployer/up.sh#L16-L19) доходит до [host.sh](../../../../tools/deployer/host.sh#L95-L109). При [релизе](../../../../.github/workflows/release.yml#L33-L61) после [проверки API](../../../../.github/workflows/api.yml#L63-L72) отдельный [Host workflow](../../../../.github/workflows/host.yml#L20-L30) отправляет вебхук. У [Host](../../../../tools/deployer/host/docker-compose.host.yaml.j2#L12-L29) обновление start-first без healthcheck. | Ответ вебхука подтверждает приём команды. На домене в этот момент ещё может отвечать прежняя версия. Для API [заданы два адреса](../../../../tools/deployer/api/api.env.j2#L1-L4). Публичным является `NEXT_PUBLIC_HOST_SERVICE_URL`. |

**Прогрев кеша.** В [конце seed](../../../../apps/api/src/db/seed.ts#L371-L417) очистка и обновление layout выполняются с обработкой ошибок. Запланированный через таймер запрос прогрева не ожидается до `exit(0)` и по умолчанию использует GET. [Agent](../../../../libs/modules/agent/models/agent/backend/app/api/src/lib/controller/singlepage/index.ts#L81-L110) регистрирует POST. Сам [прогрев](https://github.com/singlepagestartup/singlepagestartup/blob/626b92337cccca499da5d23e9db03f05c7fe6847/libs/modules/agent/models/agent/backend/app/api/src/lib/controller/singlepage/page/cache.ts#L41-L109) обращается к внутреннему Host и продолжает работу при отдельных сбоях. Его завершение не удостоверяет доступность каждого канонического URL.

## Кто знает публичные адреса

1. [Host Page Service](../../../../libs/modules/host/models/page/backend/app/api/src/lib/service/singlepage/index.ts#L266-L369) раскрывает маски и пагинацию, учитывает приоритет конкретных страниц, фильтрует варианты записей. [Routing](../../../../libs/modules/host/models/page/backend/app/api/src/lib/service/singlepage/routing/index.ts#L444-L512) учитывает публичные источники и гостевой доступ. Результат [IPageUrl](../../../../libs/modules/host/models/page/sdk/model/src/lib/index.ts#L32-L38) содержит путь, ID Page и вариант. У одной Page может быть много адресов.
2. [Серверный SDK](../../../../libs/modules/host/models/page/sdk/server/src/lib/singlepage/actions/urls.ts#L14-L38) читает `/api/host/pages/urls`. [Sitemap](https://github.com/singlepagestartup/singlepagestartup/blob/626b92337cccca499da5d23e9db03f05c7fe6847/apps/host/app/sitemap.xml/route.ts#L15-L91) отдельно исключает `noindex`, разворачивает настроенные языки, применяет [канонизацию](../../../../libs/shared/utils/src/lib/routes/seo.ts#L13-L59), удаляет дубликаты и сортирует. Поэтому одного `Page.urls()` недостаточно.
3. [Генератор XML](../../../../libs/shared/utils/src/lib/routes/sitemap.ts#L12-L42) пишет `loc` без `lastmod`. Возможен индекс частей `?part=N`. Каждая часть запрашивается отдельно. При ошибке возможен 503, при корректной пустой выборке — 200. Кеш общего доступа допускает 60 секунд. [Robots](../../../../apps/host/app/robots.txt/route.ts#L5-L27) указывает корневую карту.
4. [SEO-сервис](../../../../libs/modules/host/models/page/backend/app/api/src/lib/service/singlepage/seo/index.ts#L44-L104) собирает метаданные по локали. [Описание Blog](../../../../libs/modules/blog/models/article/README.md#L92-L98) допускает публичное введение у закрытой публикации. Гостевой HTML учитывает и [навигацию между статьями](../../../../libs/modules/blog/models/widget/frontend/component/src/lib/singlepage/article/overview/default/Content.tsx#L16-L84). По ID или дате статьи нельзя вывести все изменившиеся публичные представления.

[Протокол Sitemaps](https://www.sitemaps.org/protocol.html) допускает отсутствие `lastmod`. [Google](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap?hl=ru) использует этот сигнал, если дата соответствует существенному изменению страницы. Время генерации XML или запуска seed для этого непригодно. [IndexNow](https://www.indexnow.org/documentation) обходится без дат и требует доступный файл с ключом, в том числе для [настройки через Ahrefs](https://ahrefs.com/index-now).

### Проверка на singlepagestartup.com

18 декабря 2026 года [карта](https://singlepagestartup.com/sitemap.xml) содержала 182 уникальных URL, по 91 для `ru` и `en`, без `lastmod`. [Русская](https://singlepagestartup.com/ru/blog/articles/framework-host) и [английская](https://singlepagestartup.com/en/blog/articles/framework-host) версии статьи ответили на анонимный GET с `Accept: text/html` кодом 200, собственным canonical и `index, follow`.

В двух последовательных ответах английской версии различались байты HTML, порядок текста и внутренних ссылок. Набор текстовых фрагментов и внутренних ссылок с учётом повторений совпал. Совпали и проверенные SEO-поля, и текст внутри `article[data-module="blog"][data-model="article"]`. При повторной проверке получили 241 751 и 241 565 байт. В первом потоке HTML фрагмент `S:6` предшествовал `S:5`, во втором порядок был обратным. В каждом ответе React связывал готовые фрагменты с их местами в документе. При воспроизведении обоих сохранённых ответов в Chrome с отключёнными внешними ресурсами совпали все 2 986 символов `document.body.innerText` и порядок ссылок. Общего элемента `main` в этом примере не было. [Компонент статьи](../../../../libs/modules/blog/models/article/frontend/component/src/lib/singlepage/overview-default/ClientComponent.tsx#L67-L174) выводит заголовок, основное содержимое, дополнительные блоки и навигацию. Полный HTML даёт ложные срабатывания даже в этой небольшой выборке. Пример не доказывает устойчивость произвольного шаблона.

## Настройки, права и фоновая работа

- [Admin V2](../../../../apps/host/src/components/admin-v2/Component.tsx#L118) распознаёт точный путь `/{language}/admin/settings`. [Settings](../../../../apps/host/src/components/admin-v2/settings-page/Component.tsx#L15-L29) размещает действующие операции над подсказками. [Сброс кеша](../../../../apps/host/src/components/admin-v2/settings-page/ClientComponent.tsx#L10-L33) показывает состояние мутации. [PermissionDefaults](../../../../apps/host/src/components/admin-v2/settings-page/PermissionDefaults.tsx#L25-L109) перед применением заново читает список и сохраняет неприменённые строки. [Проекция Studio](../../../../apps/studio/modules/host/page/singlepage/admin-settings/Component.tsx#L7-L25) содержит другой набор блоков.
- [Защита сброса](https://github.com/singlepagestartup/singlepagestartup/blob/626b92337cccca499da5d23e9db03f05c7fe6847/libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/index.ts#L178-L181) использует [RequestAuthenticatedAdmin](https://github.com/singlepagestartup/singlepagestartup/blob/626b92337cccca499da5d23e9db03f05c7fe6847/libs/modules/rbac/models/subject/backend/app/middlewares/src/lib/request-authenticated-admin/index.ts#L22-L80). Проверяются токен, текущий Subject и роль. Отдельное [исключение маршрута](https://github.com/singlepagestartup/singlepagestartup/blob/626b92337cccca499da5d23e9db03f05c7fe6847/libs/modules/rbac/models/permission/backend/app/api/src/lib/service/singlepage/sensitive-routes.ts#L123-L126) действует вместе с проверкой в контроллере.
- [Внутренний поиск Page](../../../../libs/modules/host/models/page/backend/app/api/src/lib/service/singlepage/search/index.ts#L156-L266) и [репозиторий](../../../../libs/modules/host/models/page/backend/app/api/src/lib/repository/search.ts#L72-L177) показывают пакетную обработку, курсор, временное владение задачей и сохранение старых данных при сбое. [Поисковые пути](../../../../libs/modules/host/models/page/backend/app/api/src/lib/service/singlepage/search/paths.ts#L56-L62) пропускают пагинацию. [Markdown SDK](../../../../libs/modules/host/models/page/sdk/server/src/lib/singlepage/actions/content.ts#L14-L33) не различает часть отказов и отсутствие документа. Его покрытие ограничено зарегистрированными блоками.
- [Agent](../../../../libs/modules/agent/models/agent/README.md#L38-L86) запускает задания по записям с интервалом. [Очередь](../../../../libs/modules/agent/models/agent/backend/app/api/src/lib/service/singlepage/cron-queue/index.ts#L26-L76) и [AgentRun](../../../../libs/modules/agent/models/agent/backend/app/middlewares/src/lib/agent-run/index.ts#L34-L85) восстанавливают работу после потери исполнителя. Внешний запрос может повториться. [Analytic Metric](../../../../libs/modules/analytic/models/metric/backend/repository/database/src/lib/fields/singlepage.ts#L3-L10) хранит название и целое число. [Notification](../../../../libs/modules/notification/models/notification/README.md#L68-L92) описывает повторную доставку.
- [Google OAuth для входа](https://github.com/singlepagestartup/singlepagestartup/blob/626b92337cccca499da5d23e9db03f05c7fe6847/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/oauth/start.ts#L209-L223) запрашивает профиль и почту. Права на Search Console требуют отдельного согласия. [Логгер действий](../../../../libs/middlewares/src/lib/actions-logger/index.ts#L61-L159) может записывать запрос и ответ. [Page](../../../../libs/modules/host/models/page/backend/app/api/src/lib/configuration.ts#L16-L31) участвует в dump и seed.

## Границы проверки

Проверены исходники, публичные HTTP-ответы и существующие тесты. Подключения к кабинетам, выдача ключа Host, отправка URL и доставка новых оповещений в этом исследовании не запускались. Успешная загрузка карты сайта подтверждает доступ к XML. Статус обработки карты, наличие конкретной страницы в индексе и переходы из поиска требуют отдельных данных.

| Проверка на Node 24.22.3                                  | Результат |
| --------------------------------------------------------- | --------- |
| Host — proxy, sitemap.xml, robots.txt и контейнер админки | 90 тестов |
| Модуль Host — Page, SEO, поиск и клиентский SEO SDK       | 53 теста  |
| API — повторный seed связей виджетов на фикстурах         | 15 тестов |
| RBAC — middleware действующего администратора             | 4 теста   |
| Portainer — ожидание обновления сервиса                   | 9 тестов  |

Прошёл 171 тест, включая 162 проверки Jest в десяти наборах и 9 проверок `node --test`. Тесты seed используют связи виджетов. Проверка переноса локальной статьи в рабочем окружении описана в плане.

### Как воспроизвести

Из корня проекта запускать `node --experimental-vm-modules node_modules/jest/bin/jest.js --config <проект>/jest.config.ts --runInBand --runTestsByPath <пути от корня>` для каждого проекта.

- `apps/host` — `proxy.spec.ts`, `app/sitemap.xml/route.spec.ts`, `app/robots.txt/route.spec.ts` и `src/components/admin/ClientComponent.spec.tsx` внутри проекта.
- `libs/modules/host` — внутри `models/page/backend/app/api/src/lib/service/singlepage` файлы `index.spec.ts`, `seo/index.spec.ts` и `search/index.spec.ts`, также `models/page/sdk/client/src/lib/singlepage/seo.spec.ts` относительно проекта.
- `apps/api` — `src/db/seed.spec.ts`.
- `libs/modules/rbac` — `models/subject/backend/app/middlewares/src/lib/request-authenticated-admin/index.spec.ts`.
- Отдельно выполнить `node --test tools/deployer/portainer/wait-service.test.mjs`.

## Проверка на production 19 декабря 2026 года

В ревизии `08c652fed7` у 158 из 182 адресов карты были непустые блоки Page.content. У 22 адресов двух локалей шаблона услуг HTML показывал сообщение о недоступной услуге при 200 и разрешённой индексации. У двух локалей закрытой статьи гостевой Markdown отключён. В выборке из 24 повторных чтений 22 содержательных ответа совпали. Две локали демоуслуги вновь вернули 404. При замене русского заголовка в копиях публичных блоков изменились хеши четырёх страниц. Правка только общего подвала их не меняла.

Источник адресов — `apps/host/app/sitemap.xml/route.ts:14`. Из ответа `Page.content` нужны упорядоченные блоки перед добавлением меню, подвала и инструкций Agent в `apps/host/app/[language]/[[...url]]/markdown.ts:95`. Для цены важна сумма публичного предложения с валютой. Условие публикации услуги определено в `libs/modules/rbac/models/widget/frontend/markdown/src/lib/singlepage/service-offers.ts:120`.

В production API работает по UTC. Задаче в 04:00 МСК соответствует `0 1 * * *`. Планировщик допускает первый запуск сразу после регистрации в `libs/modules/agent/models/agent/backend/app/api/src/lib/service/singlepage/agent-run/index.ts:179`. Поэтому обработчик дополнительно проверяет день и время.

## Known Pitfalls (from implementation)

### Incident 4 — Отказ при чтении страниц

- **Phase**: Implement
- **Occurrences**: 2
- **Symptom**: В двух запусках параллельно со сборкой Host срабатывал таймаут хранилища лимитов. В первом случае 32 запроса содержимого получили 503.
- **Root Cause**: В журнале API зафиксирован таймаут хранилища лимитов в 250 мс.
- **Fix**: Повторная проверка прочитала 112 из 112 страниц. Сбой чтения не даёт разрешения публиковать URL.
- **Preventive Action**: Отдельно проверять число пропущенных страниц и повторять обход при восстановлении зависимостей.
- **References**: `Host Page / indexing / fingerprint`.

### Incident 5 — Повторный импорт обложки

- **Occurrences**: 1
- **Stage**: Implement — SEO
- **Symptom**: После замены файла повторный импорт мог создать вторую связь. Две похожие связи могли стать одной.
- **Root Cause**: Пара конечных точек меняется при выборе файла и не отличает похожие связи.
- **Fix**: Репозиторий PagesToFileStorageModuleFiles сопоставляет связь по UUID снимка, а ID страницы и файла переносит по отдельности. Только seed может сохранить исходный UUID при вставке.
- **Reusable Pattern**: Проверять повторный импорт, замену файла, две похожие связи, более свежие локальные правки и права на каждую запись.

### Incident 6 — Вариант страницы в предпросмотре

- **Occurrences**: 1
- **Stage**: Implement — SEO
- **Symptom**: Предпросмотр учитывал прежнюю видимость при смене варианта страницы.
- **Root Cause**: Сервис проверял вариант до применения черновика.
- **Fix**: В закрытом предпросмотре сервис применяет вариант до проверки публичности и проверяет конкретный динамический адрес будущей открытой страницы.
- **Reusable Pattern**: Для одного адреса проверять оба направления смены видимости, чужой ID и отказ публичного маршрута для скрытой страницы.

### Incident 7 — Набор адреса с языковым префиксом

- **Occurrences**: 1
- **Stage**: Implement — SEO
- **Symptom**: При ручном вводе исчезала часть пути сразу после набора /ru.
- **Root Cause**: Поле показывало нормализованное значение вместо вводимого пути.
- **Fix**: Форма сохраняет ввод и отдельно готовит путь для запроса. При наличии параметров или фрагмента запрос блокируется.
- **Reusable Pattern**: Проверять ввод по одному символу и переключение языка на реальном динамическом адресе.

## Текст и обложка страницы

[Yoast](https://yoast.com/help/yoast-seo-settings-content-types/) разделяет настройки поисковой выдачи и карточки для соцсетей. [Rank Math](https://rankmath.com/kb/meta-box-social-tab/) позволяет переиспользовать значения в карточках разных сетей. В SPS отдельные тексты нужны по языкам. Итоговое значение зависит ещё и от маски, которая может подставлять поля статьи, товара или страницы.

На локальной странице `/blog` две связи PagesToMetadata с приоритетом `-1`. При равном приоритете выбирается связь с меньшим ID. Оба шаблона используют одинаковые маски и одно изображение из File Storage. В снимке проекта для этой страницы одна связь. Замена файла общего шаблона затронула бы все его страницы. Прямая связь Page с файлом даёт странице собственную обложку и сохраняет шаблон как запасной вариант.
