---
date: 2026-12-24T21:41:54Z
researcher: flakecode
git_commit: addaf9d4c7925add50e57a2105415857b4e976de
branch: main
repository: singlepagestartup
topic: "Синхронизировать удаление записей через dump и seed и добавить destroy"
tags: [research, codebase, crud, dump, seed, rbac, consistency, sdk, mcp]
status: complete
last_updated: 2026-12-24
last_updated_by: flakecode
---

# Research: Синхронизировать удаление записей через dump и seed и добавить destroy

**Date**: 2026-12-24
**Researcher**: flakecode
**Git Commit**: `addaf9d4c7925add50e57a2105415857b4e976de`
**Branch**: `main`
**Repository**: singlepagestartup

## Research Question

Почему локальная правка доходит до сервера, а удаление теряется? Где SPS формирует список, открывает запись, считает результаты и показывает материал по связи? Что ещё удаляется вместе со строкой и какие копии сохраняются?

Требования [задачи #603](https://github.com/singlepagestartup/singlepagestartup/issues/603) от 24 декабря. Главный критерий — удалённая запись отсутствует уже в обычном `find`, даже когда клиент запрашивает только ID. Для хранения отметки рассматривается поле `deletedAt`. Исходный `variant` сохраняется. Случайные совпадения длинных `slug` имеют низкий приоритет. Физический `destroy` обязателен для удаления пользовательских данных. Штатный перенос должен охватывать все данные, включая закрытые материалы и их связи.

## Summary

1. **Отсутствие файла ничего не меняет на сервере.** Обычный `delete` стирает строку. При следующем `dump` файл удалённой строки исчезает. `seed` обходит входящие JSON, сопоставляет строки и вызывает вставку или обновление. При проверке `seed` с хранилищем в памяти последняя версия осталась на принимающей стороне.
2. **Для списка, счётчика и карточки выполняются разные запросы.** В списке могут быть только метаданные. SDK получает содержимое по ID после пагинации и пропускает недоступные карточки. Запись может попасть в `count` и занять место на странице списка, даже если на запрос по ID сервер затем ответит 404. Сейчас в схеме нет признака удаления, а параметр `deleted=only` не меняет SQL.
3. **Дамп и сид охватывают часть базы.** В исходниках 213 сущностей. Общие команды доходят до 101 включённой конфигурации. У 83 из них экспорт зависит от прав гостя. При импорте Widget и его размещение имеют ещё по одному исключению. В репозитории есть 5 219 отслеживаемых JSON со снимками. Репозиторий публичный. Права на API не ограничивают чтение опубликованного файла.
4. **Изменение поля и физическое удаление дают разные последствия.** PostgreSQL отслеживает обе операции для кешей. Каскадное удаление и триггер очистки точечных прав срабатывают на `DELETE`. Файлы, поисковые документы и доступ к общим материалам имеют собственные правила.

## Detailed Findings

### 1. Охват схем и переноса

В столбцах «Модели» и «Связи» числитель показывает, у скольких сущностей включены и дамп, и сид. Знаменатель показывает общее число сущностей. Столбец CLI учитывает только включённые сущности тех модулей, которые вызывают обе команды. Следующий столбец показывает, у скольких из этих сущностей задан `recordRoute`. Последний столбец считает пакеты с вызовами `.select()`, `.selectDistinct()` или `.selectDistinctOn()` в коде backend API сущности. Один пакет может содержать много запросов, включая внутренние проверки и блокировки.

| Модуль            |    Модели |      Связи |     CLI | Из них с recordRoute | Пакеты с select |
| ----------------- | --------: | ---------: | ------: | -------------------: | --------------: |
| `agent`           |       2/2 |        0/0 |       2 |                    0 |               0 |
| `analytic`        |       1/2 |        0/0 |       0 |                    0 |               0 |
| `billing`         |       2/6 |        0/7 |       2 |                    1 |               7 |
| `blog`            |       3/3 |        8/8 |      11 |                   11 |               1 |
| `broadcast`       |       1/2 |        0/1 |       1 |                    0 |               2 |
| `crm`             |       5/9 |       6/12 |      11 |                   11 |               5 |
| `ecommerce`       |       6/7 |      15/39 |      21 |                   19 |              12 |
| `file-storage`    |       2/2 |        1/1 |       3 |                    3 |               1 |
| `host`            |       4/4 |        7/7 |      11 |                   11 |               1 |
| `knowledge`       |       0/2 |        0/2 |       0 |                    0 |               4 |
| `notification`    |       3/4 |        0/2 |       3 |                    1 |               1 |
| `rbac`            |       3/7 |       7/26 |      10 |                    4 |              15 |
| `social`          |       3/9 |       2/28 |       5 |                    2 |               5 |
| `startup`         |       1/1 |        0/0 |       1 |                    0 |               0 |
| `website-builder` |       7/7 |      13/13 |      20 |                   20 |               1 |
| **Итого**         | **43/67** | **59/146** | **101** |               **83** |          **55** |

Сверены `libs/modules/*/{models,relations}/*/backend/app/api/src/lib/configuration.ts` и списки приложений модулей. Во всех 213 конфигурациях значения `repository.dump.active` и `repository.seed.active` совпадают. В `apps/api/src/db/dump.ts:1-159` и `apps/api/src/db/seed.ts:5-365` перечислены 14 модулей. У `analytic` зарегистрирован Widget с включённым переносом, но вызова модуля в этих командах нет. См. `libs/modules/analytic/backend/app/api/src/lib/apps.ts:17-27` и `libs/modules/analytic/models/widget/backend/app/api/src/lib/configuration.ts:19-29`.

Для последнего столбца разобраны деревья TypeScript в 3 068 отслеживаемых файлах `backend/app/api/src/lib/**/*.ts` внутри моделей и связей. Исключены `*.spec.ts`, `*.test.ts`, `*.d.ts`, каталоги тестов и фикстур. Найден 321 вызов с указанными именами. Подсчёт не включает SQL в строках и код за пределами этих пакетов, не проверяет тип получателя и не означает, что все запросы возвращают данные пользователю.

### 2. Где теряется удаление

`start.sh:11-17` запускает `./migrate.sh seed` перед API. После миграций и проверки Consistency скрипт вызывает `api:db:seed` (`migrate.sh:9-31`). Цели Nx определены в `apps/api/project.json:85-104`. Сначала идут модели, потом связи. Внутри модуля экспорт и импорт моделей допускают параллельное выполнение. Импорт связей идёт в порядке регистрации и передаёт последующим операциям результаты предыдущих (`libs/shared/backend/api/src/lib/app/module/index.ts:165-203`).

`dump` и `seed` используют тот же `find`, что и обычный CRUD. Дамп получает через него строки для экспорта. Сид один раз запрашивает список, затем ищет совпадения для каждой записи с полным ключом. Если строка скрыта от обоих запросов, дамп её не выгрузит, а сид при получении файла попытается вставить запись. Таблица ниже описывает `libs/shared/backend/api/src/lib/repository/database/index.ts`.

| Шаг           | Что делает код                                                                                                                                                                                      | Строки           |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| Удаление      | Читает строку по полю, выполняет SQL `DELETE … RETURNING` с `writeScope`. Для зарегистрированного маршрута отзывает права в той же транзакции                                                       | 520–565          |
| Дамп          | При выключенном флаге выходит, оставляя прежние файлы. Иначе вызывает `find`, применяет `include` и `selectDumpRecords`, удаляет прежние JSON и пишет по файлу `<id>.json` на строку                | 758–807          |
| Чтение снимка | Читает JSON и один раз запрашивает начальный список строк приёмника. Перебирает только входящие записи. Для каждой проверяет `seed.include`                                                         | 809–846          |
| Поиск пары    | Подставляет результаты преобразований и вычисляет фильтры. Если все значения фильтров истинны, снова вызывает `find` с `filters.and`. При отсутствии совпадения или неполном ключе вставляет строку | 847–902, 934–956 |
| Сравнение     | Обходит каждое совпадение. Строка приёмника сохраняется при строгом `db.updatedAt > dump.updatedAt`. При равенстве дат выполняется обновление. Перед ним исключается входящий ID                    | 903–933          |
| Связи         | В результат попадают `dump`, `new` и при совпадении `old`. Более свежая серверная строка тоже даёт соответствие ID для следующих связей                                                             | 903–956          |

При обычной вставке репозиторий убирает исходный ID. Для Widget база выдаёт UUID, и сид ищет существующую запись по `slug`. Связь статьи с Widget сопоставляется по `variant` и двум ID после подстановки. Если для участника нет результата импорта, фильтр использует исходный ID. Таким образом, смена `variant` у этого размещения меняет ключ поиска даже при тех же участниках. Длина случайного `slug` на это не влияет.

- `libs/shared/backend/api/src/lib/repository/database/index.ts:448-512`, `libs/modules/website-builder/models/widget/backend/repository/database/src/lib/fields/singlepage.ts:19-31` и `libs/modules/website-builder/models/widget/backend/app/api/src/lib/configuration.ts:29-50`.
- `libs/modules/blog/relations/articles-to-website-builder-module-widgets/backend/app/api/src/lib/configuration.ts:34-121` содержит фильтры и преобразователи. В `libs/modules/rbac/relations/subjects-to-blog-module-articles/backend/app/api/src/lib/configuration.ts:19-85` включена связь с Subject. У самого Subject оба флага выключены в `libs/modules/rbac/models/subject/backend/app/api/src/lib/configuration.ts:22-28`.

Из 43 включённых моделей 41 использует `slug`, включая особую обработку адреса у Page. Permission использует тип, путь и метод. Metadata ищет ID, затем сравнивает время создания и остальные поля. Из 59 связей 54 используют пару ID, ещё две добавляют к ней `variant`. В оставшихся трёх случаях ключом служит SKU, набор признаков размещения Layout или ID связи Page с File. Последняя при вставке сохраняет исходный UUID.

Примеры в `libs/modules/host/models/metadata/backend/app/api/src/lib/configuration.ts:32-59`, `libs/modules/rbac/models/permission/backend/app/api/src/lib/configuration.ts:29-48`, `libs/modules/ecommerce/relations/stores-to-products/backend/app/api/src/lib/configuration.ts:31-38`, `libs/modules/host/relations/pages-to-layouts/backend/app/api/src/lib/configuration.ts:49-94` и `libs/modules/host/relations/pages-to-file-storage-module-files/backend/app/api/src/lib/repository.ts:9-21`.

Для уже исчезнувшего JSON в текущем импорте нет записи о причине исчезновения. Цикл не сравнивает множество ID с предыдущим выпуском и не ведёт список установок, получивших удаление. Восстановление из старого снимка также проходит обычный поиск и вставку, если совпадений больше нет.

### 3. Закрытая публикация и границы дампа

У статьи, размещения и Widget разные записи и права. На пути от локальной статьи к читателю действуют следующие условия.

| Участок                          | Текущее поведение                                                                                                                                                                                                                                                                                     |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Экспорт с явным `recordRoute`    | `dump()` запускает `find` внутри `withRecordReadScope(route, undefined, …, true)`. При отсутствии пользователя видимость вычисляется для гостя. Сначала учитывается точное право GET. При его отсутствии может подойти правило коллекции. Закрытый ролевой доступ сам по себе видимости гостю не даёт |
| Экспорт без явного `recordRoute` | Репозиторий вызывает обычный `find`. Остаются ограничения конкретного репозитория, `dump.include`, `selectSchema` и `selectDumpRecords`                                                                                                                                                               |
| Импорт Widget и размещения       | Два независимых фильтра `seed.include` исключают `content-protected-rich` и `private`. Это происходит до преобразования ID. У обеих сущностей `super.seed` обёрнут в транзакцию                                                                                                                       |
| Права на новом месте             | При вставке `startsPublic` исключает из выдачи начальных публичных прав закрытые Widget, размещения, вложенные материалы и приватные файлы. Сид с обновлением существующей строки не вызывает выдачу начальных прав                                                                                   |
| Экспорт RBAC                     | Не переносятся HTTP-пути с UUID в отдельном сегменте, персональные и некоторые локальные роли, а также связанные назначения. Если переносимое разрешение потеряло бы последнюю роль и стало публичным, выгрузка завершается ошибкой                                                                   |
| Экспорт File                     | `readScope` исключает строки с приватным дайджестом. `include` дополнительно проверяет префикс `private:` и старые чеки в обоих направлениях. `selectDumpRecords` учитывает защиту чеков Ecommerce. JSON содержит описание объекта, байты обслуживает хранилище                                       |

Код проверки гостя находится в `libs/shared/backend/api/src/lib/repository/database/record-access.ts:118-154`, `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/record-access.ts:25-86` и `libs/modules/rbac/models/subject/backend/app/api/src/lib/repository.ts:271-375`. Фильтры и назначения описаны в `libs/modules/rbac/models/permission/README.md:142-157`, `libs/modules/rbac/relations/roles-to-permissions/backend/app/api/src/lib/repository.ts:11-34`, `libs/modules/file-storage/models/file/backend/app/api/src/lib/configuration.ts:14-44` и `libs/modules/file-storage/models/file/backend/app/api/src/lib/repository.ts:26-74`.

Два предиката импорта закреплены в `libs/modules/blog/backend/app/api/src/lib/configuration.spec.ts:16-53`. Второй тест проверяет уже сохранённые файлы. В ревизии исследования среди 233 Widget и 124 размещений Article → Widget оба закрытых варианта отсутствуют. Подсчёт относится только к снимкам в Git.

**Где остаются копии.** Путь к файлам задаёт сама сущность, например `libs/modules/website-builder/models/widget/backend/repository/database/src/lib/index.ts:18`. По маске `libs/modules/*/*/*/backend/repository/database/src/lib/data/*.json` в Git числится 5 219 файлов, в том числе 21 у пяти сущностей с выключенным переносом. `Dockerfile:38` копирует дерево проекта в образ. Правила `.dockerignore` оставляют эти JSON в контексте сборки. На дату проверки [репозиторий](https://github.com/singlepagestartup/singlepagestartup) публичный. Удаление строки PostgreSQL не меняет прошлые коммиты, выпущенные образы или чужие копии. Резервные копии и правила хранения на конкретных серверах не обследовались.

### 4. Что возвращают API, SDK и MCP

`apps/api/app.ts:123-147` подключает авторизацию, Consistency, обработку прав, разбор запроса и модули. Авторизация получает метод и путь (`libs/middlewares/src/lib/is-authorized/index.ts:43-63`). Обычный REST-контроллер выбирает `service.records?.() ?? service`. В нём есть `GET /`, `GET /count`, `GET /:uuid` и `DELETE /:uuid`. Методов `destroy` и `restore` в общем контракте нет. Экспортированные обработчики dump и seed отсутствуют в этой таблице маршрутов, хотя `README.md:478` упоминает GET дампа. Для штатного переноса используются команды Nx.

| Чтение         | Фактический путь                                                                                                                                                                                                                                |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `find`         | Обработчик передаёт `parsedQuery`. Для зарегистрированной коллекции ответ содержит `metadataOnly: true`, ID, даты, slug и у связи порядок. Запрос строит SQL с `readScope`, контекстом видимости и фильтрами до `limit` и `offset`              |
| `count`        | Применяет те же условия к SQL `count(*)` без пагинации. Клиент получает число, даже если позже не смог открыть часть карточек                                                                                                                   |
| `findById`     | Обработчик передаёт только ID. В общем сервисе путь проходит через `findFirstByField` и `findByField`. В SQL используются `readScope` и равенство ID. Права на маршрут проверяются отдельно. Если обработчик не получил строку, он отвечает 404 |
| Поиск по URL   | У `publicSlugIds` свой SQL с обязательным гостевым доступом и лимитом. Host дополнительно читает кандидатов по ID                                                                                                                               |
| `findOrCreate` | Ищет совпадение через `repository.find` по всем переданным полям. При пустом результате вызывает вставку. Сохранившиеся в таблице уникальные значения продолжают участвовать в проверке ограничений                                             |

В обычной коллекции запрос метаданных или точное сравнение внешнего ключа может обходиться без проверки прав на тело каждой строки. Сортировка и фильтры по содержимому включают её до выборки. Обязательное чтение при дампе отличается от обоих случаев. Общий `readScope` возвращает `undefined`, `writeScope` по умолчанию использует его же. Обновление и удаление читают строку по полю до записи, а `consumeFirstByField` выполняет условный UPDATE без предварительного чтения.

- `libs/shared/backend/api/src/lib/controllers/rest/index.ts:35-84`, `libs/shared/backend/api/src/lib/middleware/parse-query/index.ts:21-84`, `libs/shared/backend/api/src/lib/controllers/rest/handler/find/index.ts:32-57`, `libs/shared/backend/api/src/lib/controllers/rest/handler/count/index.ts:28-47`, `libs/shared/backend/api/src/lib/controllers/rest/handler/find-by-id/index.ts:31-45`.
- `libs/shared/backend/api/src/lib/output-schema/index.ts:5-20`, `libs/shared/backend/api/src/lib/repository/database/index.ts:153-205`, там же строки 227–232, 266–446 и 567–649. `libs/shared/backend/api/src/lib/service/crud/actions/find-or-create/index.ts:17-41`.
- `libs/modules/host/models/page/backend/app/api/src/lib/service/singlepage/routing/index.ts:322-389` и строки 422–425.

**Другие способы чтения.** У File и Identity собственные `readScope` для приватных файлов и входящих идентификаторов. В Order и Knowledge Source отдельные проверки допустимых полей делегируют запросы `super.find` и `super.count`. У связи Subject → Identity для CRUD есть отдельный `RecordsRepository`. Billing собирает `findPopulate` и `findByIdPopulate` для Transaction в одном снимке, читая обе стороны связей и вложенные строки. История кошелька и состав закрытого Widget также используют прямой SQL. Такие выборки не проходят через общий `Database.find`.

- `libs/modules/rbac/models/identity/backend/app/api/src/lib/repository.ts:35-37`, `libs/modules/ecommerce/models/order/backend/app/api/src/lib/repository.ts:83-118`, `libs/modules/knowledge/models/source/backend/app/api/src/lib/repository.ts:16-52`, `libs/modules/rbac/relations/subjects-to-identities/backend/app/api/src/lib/service/singlepage/records.ts:22-42`.
- `libs/modules/billing/models/transaction/backend/app/api/src/lib/service/singlepage/index.ts:110-205`, `libs/modules/billing/models/transaction/backend/app/api/src/lib/repository.ts:82-139`, `libs/modules/website-builder/models/widget/backend/app/api/src/lib/repository/publication-material.ts:165-224`.

**Admin V2 и SDK.** Общий `find` по метаданным дочитывает уникальные ID с правами текущего клиента, не передавая параметры списка. 401, 403 и 404 при дочитывании пропускают элемент. В режиме `metadataOnly` этой стадии нет. В Admin V2 список получает параметры страницы, счётчик отдельно получает только фильтры, а строка открывается по ID. См. `libs/shared/frontend/api/src/lib/actions/find/index.ts:47-108` и строки 142–183, `libs/shared/frontend/components/src/lib/singlepage/admin-v2/table/client.tsx:84-140`, `libs/shared/frontend/components/src/lib/singlepage/admin-v2/table-row/client.tsx:26-42`.

**MCP.** Оба транспорта используют `createMcpServer`. Итоговый каталог объединяет Singlepage и Startup. У модели и связи есть find, count, get, предварительный просмотр удаления и подтверждение. Например, `model-record-delete-preview` читает карточку и выдаёт токен для селектора и ID. `model-record-delete-apply` принимает `confirm: true`, сверяет токен и вызывает `descriptor.api.delete` с заголовками вызывающего пользователя. Для Widget это серверная фабрика, затем HTTP DELETE по пути с ID, REST-контроллер, сервис и репозиторий. Ответ SDK попадает в поле `data` объекта `{ ok, type, data }`, который MCP возвращает текстом JSON. Для физического удаления сейчас служит `delete`. Отдельного `destroy` в каталоге нет.

- `apps/mcp/actions.ts:7-18`, `apps/mcp/content-management/index.ts:7-21`, `apps/mcp/content-management/singlepage/index.ts:44-57`, `apps/mcp/content-management/singlepage/models/model-record-delete-apply/index.ts:11-33`.
- `apps/mcp/lib/content-management/schemas.ts:100-145` и строки 188–210, `apps/mcp/lib/content-management/operations.ts:255-329` и строки 919–983, `apps/mcp/lib/content-management/registry.ts:358-402`, `apps/mcp/lib/content-management/response.ts:3-29`.
- `libs/modules/website-builder/models/widget/sdk/server/src/lib/singlepage/index.ts:13-19`, `libs/shared/frontend/server/api/src/lib/factory/index.ts:149-163`, `libs/shared/frontend/api/src/lib/actions/delete/index.ts:22-49`, `libs/modules/website-builder/models/widget/backend/app/api/src/lib/controller/singlepage/index.ts:6-10`.

### 5. Страница, поиск и кеши

**Чтение статьи.** Host запускает Page в варианте `document`. Композиция Blog передаёт slug, Article получает записи через `find` и вызывает `notFound()` при пустом результате. Гостевой серверный компонент отдельно загружает метаданные размещений, затем связь и Widget по ID. Закрытый блок клиент загружает с правами текущего Subject. Связи с дочерними материалами и каждый объект читаются отдельно.

- `apps/host/app/[language]/[[...url]]/page.tsx:31-47`, `libs/modules/blog/models/widget/frontend/component/src/lib/singlepage/article/overview/default/Content.tsx:117-160`.
- `libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/me/blog-module/article/private-content-default/server.tsx:21-124`, `libs/modules/rbac/models/subject/sdk/client/src/lib/singlepage/blog-module/article/widget-content/index.ts:27-82`, `libs/modules/website-builder/models/widget/sdk/client/src/lib/singlepage/publication-materials.ts:57-117`.

**Markdown и поиск.** Page получает документ в гостевом контексте. Рендерер проверяет политики связи и конечной записи. Для Article → Widget открыта политика `default`, а `content-protected-rich` скрыт в Markdown. Поиск берёт кандидатов из отдельного индекса и заново читает документы перед формированием заголовка и фрагмента.

- `libs/modules/host/models/page/backend/app/api/src/lib/service/singlepage/content/index.ts:96-198`, `libs/shared/frontend/api/src/lib/markdown/document.ts:584-659`, `libs/modules/blog/relations/articles-to-website-builder-module-widgets/frontend/markdown/src/lib/singlepage/variants.ts:8-18`, `libs/modules/website-builder/models/widget/frontend/markdown/src/lib/singlepage/content-protected-rich/Markdown.ts:1`.
- `libs/modules/host/models/page/backend/app/api/src/lib/service/singlepage/search/index.ts:129-152`, `libs/modules/host/models/page/backend/app/api/src/lib/repository/search.ts:134-156`.

**После записи.** В React Query ключ включает путь, параметры, пользователя и хост. Клиентская мутация `delete` с ID убирает элемент из списков, удаляет кеш карточки и помечает счётчик устаревшим. Без ID обновляется только список. Ответ `update` с ID объединяется с имеющимися строками, отдельные проекции запрашиваются повторно. В этой ветке нет локального обновления счётчика.

При CLI-импорте не выполняются клиентские обработчики мутаций. Триггер Consistency учитывает старые и новые ключи при INSERT, UPDATE и DELETE. Диспетчер обрабатывает очередь, обновляет теги Next и публикует события. Открытый клиент повторно читает активные запросы при изменении их версий. После сида при включённом HTTP-кеше запускается его очистка, при наличии ключа RBAC запрашивается ревалидация корневого layout. Ошибки этих двух вызовов записываются в журнал. Успешное завершение сида само по себе не подтверждает обновление открытой страницы.

- `libs/shared/frontend/client/api/src/lib/consistency/index.ts:38-76`, `libs/shared/frontend/client/api/src/lib/factory/index.ts:612-635` и строки 676–699, `libs/shared/frontend/client/api/src/lib/cache/index.ts:137-191`.
- `libs/providers/db/src/lib/drizzle/migrations/0015_consistency-capture.sql:35-84`, `libs/providers/db/src/lib/consistency/index.ts:265-312`, `libs/shared/frontend/server/api/src/lib/factory/read-next.ts:16-68`, `apps/host/src/components/revalidation/ClientComponent.tsx:188-229`, `apps/api/src/db/seed.ts:367-391`.

### 6. Физическое удаление, связи и срок хранения

Из 288 внешних ключей действующих сущностей 249 используют `CASCADE`, 36 — `RESTRICT`, 3 — `NO ACTION`. Одному ключу может соответствовать много зависимых строк. Изменение поля через UPDATE не запускает `ON DELETE CASCADE`. В последних снимках Drizzle есть 66 ограничений уникальности и 49 уникальных индексов. Из ограничений 48 действуют только на `slug`. Включённая в индекс строка сохраняет своё значение ключа.

При обычном удалении репозиторий вызывает `recordAccess.remove`. PostgreSQL также выполняет `sps_rc_record_delete` после физического удаления, включая прямой SQL и каскады. Он очищает точные права GET и HEAD по пути строки. Для UPDATE такого действия у этого триггера нет. См. `libs/modules/rbac/models/permission/backend/repository/database/src/lib/install-record-permissions.ts:11-70` и `libs/modules/rbac/models/subject/backend/app/api/src/lib/repository.ts:258-268`.

В основных файлах `backend/app/api/src/lib/service/singlepage/index.ts` у 25 сущностей объявлен собственный метод `delete`. Дополнительные обработчики находятся в специализированных сервисах и репозиториях. Примеры ниже показывают разные последствия одной операции.

| Вызов                             | Что происходит сегодня                                                                                                                                                                                                                                                      |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Автор снимает закрытое размещение | Сервис сверяет роли оставшихся размещений. Для общего Widget сохраняются права, нужные другим размещениям. Выбранные связи удаляются прямым SQL. В удалении статьи участвуют также права файлов и встроенные изображения                                                    |
| Заменяется содержимое Widget      | Репозиторий удаляет связи с файлами и узлы собственной композиции. Файлы остаются у File Storage                                                                                                                                                                            |
| Удаляется File                    | Для публичного объекта сервис проверяет защиту чека, удаляет строку и ставит очистку объекта в очередь. Физическое удаление у провайдера происходит после фиксации. Приватный путь отдельно работает с каталогом и откатом. У картинки публикации проверяются другие ссылки |
| Удаляется источник Knowledge      | Сервис обрабатывает файлы, связи и производные фрагменты. Удаление файла может запустить перестроение индекса                                                                                                                                                               |
| Истекает срок хранения            | Для анонимного Subject проверяются давность и блокирующие связи, затем вызывается обычный `delete`. Очистка просроченных RBAC Action и части доставок Broadcast выполняет прямой SQL                                                                                        |
| Удаляется запись с ограничениями  | Для Execution проверяются конечное состояние и зависимости. У Order есть ограничение записи для банковской котировки. В Ecommerce два триггера охраняют историю опубликованных банковских цен при каскаде                                                                   |

У строки БД, зависимых записей, файлов и ранее выгруженных копий разные пути удаления. Сроки и охват удаления на конкретных установках не установлены. Юридическая оценка не проводилась.

## Code References

Основные ветви удаления за пределами общей реализации, указанные в разделе 6.

- `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/blog/article/publications/index.ts:698-731` и строки 785–798, `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/blog/article/publication-grants.ts:100-153` — статья, права и сохранение других размещений.
- `libs/modules/blog/relations/articles-to-website-builder-module-widgets/backend/app/api/src/lib/repository.ts:57-69`, `libs/modules/website-builder/models/widget/backend/app/api/src/lib/repository/publication-material.ts:253-270` — прямое удаление размещений и вложенных материалов.
- `libs/modules/file-storage/models/file/backend/app/api/src/lib/service/singlepage/index.ts:809-853`, `libs/modules/file-storage/models/file/backend/app/api/src/lib/service/singlepage/public-upload/index.ts:177-198`, `libs/modules/file-storage/models/file/backend/app/api/src/lib/service/singlepage/private-content/index.ts:313-335` — три пути очистки объектов.
- `libs/modules/knowledge/models/source/backend/app/api/src/lib/service/singlepage/index.ts:469-503` и строки 936–966, 1085–1097 — источник, производные данные и файлы.
- `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/index.ts:861-900`, `libs/modules/rbac/models/action/backend/app/api/src/lib/repository.ts:127-152`, `libs/modules/broadcast/models/channel/backend/app/api/src/lib/repository/delivery.ts:453-468` — обработка по сроку хранения.
- `libs/modules/rbac/models/execution/backend/app/api/src/lib/service/singlepage/records/index.ts:75-89`, `libs/modules/ecommerce/models/order/backend/app/api/src/lib/repository.ts:41-63`, `libs/modules/ecommerce/relations/stores-to-products-to-attributes/backend/repository/database/src/lib/protect-bank-price-history.ts:6-14` — проверки и ограничения удаления.

## Architecture Documentation

Действующую таблицу определяет экспорт `Table`. Из 214 файлов `schema.ts` один хранит только имя снятой связи для журнала миграций (`libs/modules/rbac/relations/subjects-to-identities-to-ecommerce-module-stores/backend/repository/database/src/lib/schema.ts:1-3`). У Page есть четыре дополнительные служебные таблицы индексации и поиска (`libs/modules/host/models/page/backend/repository/database/src/lib/schema.ts:14-80`). В реестре модулей учитывается только основная таблица каждой сущности.

Во всех 213 пакетах поля Singlepage наследуются в Startup. У 205 таблиц есть `variant`. Восемь без него — RBAC Execution, Billing Transaction, CRM Task, Stage, Funnel и Funnels-to-Stages, Ecommerce Stores-to-CRM-Module-Funnels и Stores-to-Products-to-CRM-Module-Funnels. В действующих таблицах нет поля `deletedAt`. У Widget из таблицы выводятся типы, а валидаторы дополняются локализованными полями. См. `libs/modules/website-builder/models/widget/backend/repository/database/src/lib/fields/startup.ts:1-6` и `libs/modules/website-builder/models/widget/backend/repository/database/src/lib/index.ts:1-18`.

Для новых сущностей есть отдельные шаблоны `fields/singlepage.ts.template` в `tools/plugins/sps-generator-plugin/src/coder/root/libs/modules/[module]/models/[model]/backend/repository/database/files/src/lib/fields/` и соответствующем каталоге `relations/[relation]`. В существующих пакетах у каждой сущности свои миграции Drizzle и цель `repository-generate`. Общая цель `api:db:generate` перечисляет модули явно, без Analytic. При миграции `migrate.sh` включает Analytic. Регистрация Consistency берёт фактические колонки и маршрут SDK. См. `apps/api/project.json:22-83`, `libs/modules/website-builder/project.json:378-389`, `libs/shared/backend/database/config/src/lib/migrate/index.ts:81-121`, `libs/shared/backend/database/config/src/lib/migrate/capture/catalog.ts:26-79`.

### Проверки 24 декабря

**Изолированное воспроизведение.** В Node.js вызван настоящий `DatabaseRepository.seed` с конфигурациями Widget и Article → Widget. Список файлов, JSON, поиск строк и две операции записи заменены данными в памяти. Серверный ID отличался от исходного, `slug` сохранялся.

| Вход                                                         | Результат                                                            |
| ------------------------------------------------------------ | -------------------------------------------------------------------- |
| Новый Widget A, затем более свежий B                         | Одна вставка, затем обновление того же ID                            |
| Следующий снимок без файла                                   | Сид ничего не записал и не сопоставил ID. Версия B осталась на месте |
| Старая версия A                                              | B сохраняется, соответствие ID есть                                  |
| Изменённый текст с равной датой                              | Сид обновляет строку                                                 |
| Более свежий `variant = "deleted"`                           | Сид вызывает обычное обновление                                      |
| `content-protected-rich` и `private` в двух отдельных файлах | Сид исключил оба объекта до записи и сопоставления ID                |

Отдельно в Hono подключены общий REST-контроллер, разбор query, CRUDService и репозиторий Widget с Drizzle `pg-proxy`. Сравнивались SQL и параметры при обычном запросе и с `?deleted=only`. Для списка, счётчика и чтения по ID пары совпали. В гостевом контексте дампа появился предикат, заданный тестовой проверкой видимости. Эти проверки изолируют обработчики и запросы. Полная цепочка авторизации API и PostgreSQL в них не участвовала.

**Подключённая база разработки.** Команда `npx nx run @sps/providers-db:consistency-check` подтвердила 213 из 213 ресурсов исходного каталога. В транзакции только для чтения сверены внешние ключи и триггеры. На всех 213 таблицах установлены `sps_consistency_rows`, `sps_consistency_truncate` и `sps_rc_record_delete`. Ещё восемь зарегистрированных таблиц присутствуют в этой базе вне каталога данной ревизии. В подсчёты они не входят. При проверке очередь содержала 36 необработанных записей. Самая старая ожидала около 51 минуты, поэтому статус был `degraded: true` при пороге 2 секунды (`libs/providers/db/src/lib/consistency/index.ts:34-46`). Причина задержки не установлена. Доставка в работающий браузер не проверялась.

**Jest.** На Node.js 24.24.0 прошли 256 тестов в 18 наборах. Запуск для каждого пакета — `node --experimental-vm-modules node_modules/jest/bin/jest.js --config <пакет>/jest.config.ts --runInBand --silent --runTestsByPath <пути>`. Пути в таблице даны относительно пакета. Для краткости опущен суффикс `.spec.ts`, кроме файла TSX.

| Пакет                             | Файлы                                                                                                                                                                                  | Тестов |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -----: |
| `libs/shared/backend/api`         | `src/lib/repository/database/index`, `src/lib/controllers/rest/handler/find/unit`, `src/lib/mutation-effects/consistency-cache`                                                        |     59 |
| `apps/api`                        | `src/db/seed`                                                                                                                                                                          |     15 |
| `libs/modules/blog`               | `backend/app/api/src/lib/configuration`                                                                                                                                                |      2 |
| `apps/mcp`                        | `lib/content-management/operations`, `lib/content-management/schemas`                                                                                                                  |     28 |
| `libs/shared/frontend/server/api` | `src/lib/factory/index`, `src/lib/factory/read-next`                                                                                                                                   |     23 |
| `libs/shared/frontend/client/api` | `src/lib/factory/index`, `src/lib/factory/queries-meta`, `src/lib/cache/index`, `src/lib/consistency/index`                                                                            |     51 |
| `libs/modules/host`               | `models/page/backend/app/api/src/lib/service/singlepage/content/unit`                                                                                                                  |     34 |
| `libs/modules/rbac`               | `models/subject/frontend/component/src/lib/singlepage/me/blog-module/article/private-content-default/Reader.spec.tsx`                                                                  |     25 |
| `libs/modules/file-storage`       | `models/file/backend/app/api/src/lib/service/singlepage/unit`                                                                                                                          |      6 |
| `libs/modules/rbac`               | `models/subject/backend/app/api/src/lib/service/singlepage/blog/article/publications/unit`, `models/subject/backend/app/api/src/lib/service/singlepage/delete-anonymous-subjects/unit` |     13 |

Наборы проверяют текущее поведение, включая действующие исключения из сида. Проверка не включала полный дамп рабочей базы, импорт на второй установке, изменение данных, миграции или запросы к продакшену.

## Historical Context (from thoughts/)

В исследовании [#216](https://github.com/singlepagestartup/singlepagestartup/blob/addaf9d4c7925add50e57a2105415857b4e976de/thoughts/shared/research/singlepage/ISSUE-216.md#L95-L96) на строках 95–96 описан фоновый запуск сида в прежней ревизии. [Изменение запуска API](https://github.com/singlepagestartup/singlepagestartup/commit/6650d33f93b9ff351e70e733805d72aa85562e67) вернуло ожидание миграций и сида. Это отражено в [обзоре задач от 18 декабря](https://github.com/singlepagestartup/singlepagestartup/blob/addaf9d4c7925add50e57a2105415857b4e976de/thoughts/shared/research/singlepage/2026-12-18-issue-triage.md) и подтверждено текущим `start.sh:11-17`.

В [#502](https://github.com/singlepagestartup/singlepagestartup/commit/867f2500bd5694042c009623c20a84c9ee1b8631) появились исключения закрытого Widget и размещения из импорта. [Изменение экспорта](https://github.com/singlepagestartup/singlepagestartup/commit/36501e13e47c06f311789c72ff2bde874b6f7ab1) добавило обязательную гостевую область чтения. `tools/runtime/README.md:138-160` описывает публичные снимки и проверку закрытых пар. Требование полного переноса в #603 меняет область данных, принятую в этих материалах.

## Related Research

На момент начала работы в слое `singlepage` не было отдельного исследования по передаче удалений. Смежные документы — `thoughts/shared/research/singlepage/ISSUE-216.md` о сопоставлении ключей и `thoughts/shared/research/singlepage/2026-12-18-issue-triage.md` о запуске API и Consistency.

Локальная ревизия отстаёт от [ветки `main` на GitHub](https://github.com/singlepagestartup/singlepagestartup/commit/701d4c45a04040cae00329fc4b9b3e1d078dfae7) на 20 коммитов. Сравнение показало те же конфигурации переноса, основной репозиторий и скрипты дампа и сида. В более новой ревизии изменены подтверждение публичных метаданных в обработчиках find/count, кеш Next и повторное чтение в клиенте. Матрица и запуски тестов относятся к указанному локальному HEAD.

## Open Questions

1. Как проходит полный перенос для сущностей с отключёнными флагами, приватных файлов и точечных прав? Где хранить полный снимок и кому давать к нему доступ, если текущие файлы входят в публичный Git и образы?
2. Как сопоставить удаление с серверной строкой при разных ID и разрешить конфликт с более свежей правкой? Что считается подтверждением удаления до внедрения механизма, когда в истории есть только исчезнувший файл?
3. Какие параметры и права действуют при чтении удалённых записей в списке, по ID и в `count`? Как SDK передаёт этот режим при загрузке карточек? Входит ли восстановление в объём задачи?
4. Какой результат ожидается для связи с удалённым участником, если второй участник используется в других местах? Какие правила действуют для технической очистки, файлов и зависимых данных с ограничением удаления?
5. Какие данные и копии охватывает обязательный `destroy`? Какой результат должна получить установка, пропустившая удаление до физической очистки источника, при следующем импорте и при откате к старому снимку?
