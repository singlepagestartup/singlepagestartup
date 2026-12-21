---
date: 2026-12-20T16:07:46+03:00
researcher: flakecode
git_commit: bd72383cf3e85f403afd0e46a671fc36760a5480
branch: detached HEAD (local main)
repository: singlepagestartup
topic: "#365 — наследование Singlepage/Startup во всех частях SPS"
tags: [research, codebase, backend, controller, service, repository, configuration, app, dependency-injection, crm, knowledge, database, sdk, frontend, studio, generator]
status: complete
last_updated: 2026-12-21
last_updated_by: flakecode
---

# Research: #365 — наследование Controller и Service в Singlepage и Startup

- **Date:** 2026-12-20 16:07 +03:00
- **Researcher:** flakecode (GitHub login)
- **Git Commit:** `bd72383cf3e85f403afd0e46a671fc36760a5480`
- **Branch:** detached HEAD, совпадает с локальным `main`
- **Repository:** singlepagestartup

## Research Question

Какая часть требования [#108](https://github.com/singlepagestartup/singlepagestartup/issues/108) остаётся невыполненной по [#365](https://github.com/singlepagestartup/singlepagestartup/issues/365), как сейчас подключаются соответствующие контроллеры и сервисы к API и какие проверки нужны для подтверждения совместимости с проектами, наследующими SPS.

Исходный предмет исследования — CRM Step, Knowledge Chunk и Knowledge Source. После проверки примера Blog Article оператор подтвердил архитектурный принцип и расширил исследование на Repository, Configuration, App и все остальные части проекта. Расширенный аудит охватывает все действующие модели и relations, модульные приложения, схемы БД, SDK, UI и Markdown, Studio, общие библиотеки, приложения и генераторы. Полный список по путям сохранён в [инвентаре наследования](ISSUE-365-inheritance-inventory.md). Blog Article учитывается в статистике и исследуется отдельно в [#364](https://github.com/singlepagestartup/singlepagestartup/issues/364). Источник объёма — [ticket #365](../../tickets/singlepagestartup/ISSUE-365.md), уточнение [#108](https://github.com/singlepagestartup/singlepagestartup/issues/108#issuecomment-3414316040) и границы текущего поручения.

## Summary

SPS использует два слоя наследования, чтобы дочерний проект мог переопределить метод SPS в своём классе Startup, а вызов через стандартный публичный импорт и Inversify дошёл до этого класса. Требование #108 распространяется на Controller и Service всех моделей и связей. Контроллеры трёх указанных моделей до сих пор объявлены в корневом `controller/index.ts`, а их сервисы уже разделены коммитом [`6e8bf49992`](https://github.com/singlepagestartup/singlepagestartup/commit/6e8bf499925d9d3fb258b5a9315f7b5591adf4ae) от 11 ноября 2026 года.

| Показатель на исследованном HEAD | Количество |
| --- | ---: |
| Модели и relations с backend API bootstrap | 213 (67 моделей, 146 relations) |
| Service с публичным экспортом Startup и обоими слоями | 213 |
| Controller с публичным экспортом Startup и обоими слоями | 161 |
| Controller без слоёв в `controller/index.ts` | 10 |
| Controller без слоёв в `controller.ts` | 42 |
| Всего Controller без слоёв | 52, включая Blog Article из #364 |

Обычные REST-маршруты трёх моделей по коду создаются базовым `RESTController` и монтируются в API. Доказательств существующего сбоя CRUD или циклической зависимости у этих классов не найдено. Структурный пропуск означает, что отдельный Startup Controller сейчас отсутствует и не может быть выбран обычным bootstrap через публичный индекс. Цикл возникает при условии, что добавленный Startup наследует прежний корневой класс, а корневой индекс одновременно начинает экспортировать Startup.

Шаблоны генератора для моделей и relations уже содержат требуемые слои. Имеющийся smoke-тест model generator проверяет форму сгенерированных файлов в памяти, relation generator проверяет в том числе Service bootstrap. Подключение различимого Startup Controller через настоящий DI и HTTP для трёх моделей остаётся предметом будущей проверки. При дальнейшей нормализации пяти других relation-контроллеров обнаруживается дополнительная зависимость от генерации Admin V2 (см. ниже).

**Расширенный аудит.** На уровне основных классов API сущностей обнаружено 691 место без обоих слоёв: 52 Controller, 213 Repository, 213 Configuration и 213 App. Все корневые Service разделены, но среди их вложенных реализаций 105 файлов Singlepage не имеют соответствующего Startup-файла, включая 81 файл с экспортируемым классом. У вложенных Controller аналогичный показатель составляет 185 файлов, включая 179 файлов с классами. Эти показатели относятся к разным уровням наследования. Все 213 bootstrap сохраняют плоскую DI-композицию. Раздел 9 обосновывает единые App, Configuration и Repository. Эти 639 классов сохраняют существующую структуру.

В таблице ниже приведены дополнительные показатели. Полный перечень каждой категории, включая все 213 строк сущностей и вложенные операции, находится в [инвентаре](ISSUE-365-inheritance-inventory.md).

| Часть | С обеими точками слоёв | Плоские или частичные | Отсутствуют |
| --- | ---: | ---: | ---: |
| Repository | 0 | 213 | 0 |
| Configuration | 0 | 213 | 0 |
| App | 0 | 213 | 0 |
| Bootstrap | 0 | 213 | 0 |
| Поля Drizzle | 76 | 137 | 0 |
| SDK model | 0 | 213 (2 с парой словарей) | 0 |
| SDK client | 165 | 48 | 0 |
| SDK server | 165 | 31 | 17 |
| Frontend component | 185 | 0 | 28 |
| Markdown | 213 | 0 | 0 |

## Detailed Findings

### 1. Требование #108 и текущая точка расширения

В задаче #108, закрытой в GitHub, описана следующая структура. В комментарии от 17 октября 2025 года владелец подтверждает пример модуля Agent.

```text
backend/app/api/src/lib/
├── bootstrap.ts           # imports ./controller, ./service
├── controller/
│   ├── index.ts           # exports Controller from ./startup
│   ├── singlepage/index.ts
│   └── startup/index.ts  # extends ../singlepage
└── service/
    ├── index.ts           # exports Service from ./startup
    ├── singlepage/index.ts
    └── startup/index.ts  # extends ../singlepage
```

Соседняя модель CRM Input демонстрирует действующее определение Controller. `controller/index.ts:1` экспортирует Startup. `controller/singlepage/index.ts:1-10` содержит класс RESTController с унаследованными инъекциями (`@injectFromBase()`). `controller/startup/index.ts:1-12` наследует его, получает эффективный Service через `@inject(DI.IService)` и передаёт его в `super(service)`. Полный путь к этим файлам — `libs/modules/crm/models/input/backend/app/api/src/lib/`. Общая схема также описана в `apps/api/README.md:232-241,274-289`.

Все 213 bootstrap импортируют `Controller` и `Service` через относительные публичные точки входа `./controller` и `./service`. Связь между публичным классом и HTTP проходит через токен Inversify `DI.IController`. У базового `RESTController` конструктор внедряет `DI.IService` и привязывает обработчики к `this`, так что переопределение метода класса способно изменить обработку запроса (`libs/shared/backend/api/src/lib/controllers/rest/index.ts:31-79,156-167`).

`createAppAssembly` предоставляет отдельный механизм подмены конкретного Service для данной сборки API. Фабрика `createAppBootstrap` при наличии подмены перенастраивает `DI.IService`, сохраняет один экземпляр в assembly и передаёт его в приложение при запуске. API этой фабрики предоставляет `overrideService` и `overrideServiceWith`. Контроллер выбирается из обычного контейнерного биндинга (`libs/shared/backend/api/src/lib/app/bootstrap.ts:32-41,161-205,215-225`). Поэтому тест подмены Service не устанавливает, какой Controller выбран через корневой экспорт.

### 2. CRM Step

Step группирует поля многошаговой формы. Form связывается с Step через `forms-to-steps`, а Step с Input через `steps-to-inputs`; порядок задан в строках соответствующей связи (`libs/modules/crm/models/step/README.md:5`, `libs/modules/crm/relations/forms-to-steps/README.md:5`, `libs/modules/crm/relations/steps-to-inputs/README.md:5`). CRM Stage, Funnel и Task имеют отдельное назначение в процессе выполнения заказа.

| Backend файл (от `libs/modules/crm/models/step/backend/app/api/src/lib/`) | Текущее содержимое |
| --- | --- |
| `controller/index.ts:1-10` | `@injectable()`, `@injectFromBase()`, `Controller extends RESTController<(typeof Table)["$inferSelect"]>`. Единственный файл controller. |
| `service/index.ts:1` | Экспорт `Service` из `./startup`. |
| `service/singlepage/index.ts:1-18` | `CRUDService` с `modules` и `module` в текущей assembly. |
| `service/startup/index.ts:1-7` | Наследует `../singlepage`, содержит `reflect-metadata` и оба декоратора. |
| `bootstrap.ts:8-24` | Публичные импорты, singleton для `DI.IController` и `DI.IService`. |
| `repository.ts:1-8` | `DatabaseRepository`; конфигурация выбирает эффективную таблицу и схемы. |

Маршрут `/api/crm/steps` создаётся регистрацией `/steps` в `libs/modules/crm/backend/app/api/src/lib/apps.ts:9,77-81`. `libs/modules/crm/backend/app/api/src/lib/services.ts:17,69-71` предоставляет `createService` из bootstrap модели Step. SDK-модель задаёт путь и разные адреса для клиента и сервера в `libs/modules/crm/models/step/sdk/model/src/lib/index.ts:14-23`.

Admin V2 вызывает `api.update()` и `api.create()` через Client SDK (`libs/modules/crm/models/step/frontend/component/src/lib/singlepage/admin-v2/form/ClientComponent.tsx:4,17-19,37-46`), а вариант `find` выбирает клиентский или серверный reader (`libs/modules/crm/models/step/frontend/component/src/lib/singlepage/find/index.tsx:1-13`). RBAC Subject при отправке формы через свой сервис читает `crm.step.find`, проверяет принадлежность Step выбранной Form и использует заданный порядок (`libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/crm/form/request.ts:130-188`).

Здесь CRUD реализован через общий `CRUDService` и repository, а проверка прав и принадлежности формы/полей при её отправке относится к соответствующим операциям RBAC и CRM. Отдельный Startup Controller необходим как проектная точка расширения HTTP для Step.

### 3. Knowledge Chunk и Source

Source хранит редактируемое содержимое, хеш текста и состояние индексирования. Chunk хранит производный фрагмент текста и 768-мерный вектор для поиска. Связи `sources-to-chunks` и `sources-to-file-storage-module-files` привязывают производные фрагменты и материалы. Это два самостоятельных ресурса с SDK и REST. `libs/modules/knowledge/models/chunk/README.md:5-18`, `libs/modules/knowledge/models/source/README.md:3-19`.

| Компонент | Состояние на HEAD |
| --- | --- |
| Chunk Controller | `libs/modules/knowledge/models/chunk/backend/app/api/src/lib/controller/index.ts:1-10` содержит единственный класс, наследующий `RESTController` с типом таблицы и обоими DI-декораторами. |
| Source Controller | `libs/modules/knowledge/models/source/backend/app/api/src/lib/controller/index.ts:1-8` содержит единственный класс, наследующий `RESTController<ISelectSchema>` с обоими DI-декораторами. |
| Chunk Service | `libs/modules/knowledge/models/chunk/backend/app/api/src/lib/service/index.ts:1` экспортирует Startup, `service/startup/index.ts:1-7` наследует Singlepage. |
| Source Service | `libs/modules/knowledge/models/source/backend/app/api/src/lib/service/index.ts:1-2` экспортирует Startup и типы `IUpdateSourceProps`, `ISourceServices`; наследование в `service/startup/index.ts:1-7`. |

Публичные схемы Source, включая `ISelectSchema`, исключают приватное поле `indexAttempts` (`libs/modules/knowledge/models/source/backend/repository/database/src/lib/index.ts:5-12`). Эта деталь значима для сохранения контракта REST.

Knowledge монтирует `/chunks` и `/sources` через владельцев их bootstrap (`libs/modules/knowledge/backend/app/api/src/lib/apps.ts:3-4,30-39`); обе модели используют общие CRUD-маршруты. Индексация, поиск, генерация и переиндексация имеют отдельные маршруты приложения Knowledge (`libs/modules/knowledge/backend/app/api/src/lib/app.ts:21-59`). SDK каждой модели в `sdk/model/src/lib/index.ts:14-16` задаёт соответствующий префикс `/api/knowledge/chunks` или `/api/knowledge/sources`.

Source отличается от обычного CRUD-сервиса конфигурацией транзакций. Его bootstrap с публичным `./service` добавляет `onActivation`, которая передаёт эффективный экземпляр и assembly в `configureScopedKnowledgeSource` (`libs/modules/knowledge/models/source/backend/app/api/src/lib/bootstrap.ts:12-36`). Chunk bootstrap использует обычный singleton-биндинг (`libs/modules/knowledge/models/chunk/backend/app/api/src/lib/bootstrap.ts:10-24`).

- Chunk Service передаёт `search` и проверку индекса репозиторию, а `removeIds` устраняет повторы ID (`libs/modules/knowledge/models/chunk/backend/app/api/src/lib/service/singlepage/index.ts:10-27`). Репозиторий выполняет pgvector cosine search с учётом области источников, версии embedding index и порога близости (`libs/modules/knowledge/models/chunk/backend/app/api/src/lib/repository.ts:33-101`).
- Source Service при обычном создании сохраняет хеш содержимого. `findOrCreate` блокирует slug и вызывает `scope.create`, который сохраняет возможность проектного переопределения. Обновление и удаление проходят через операции Source (`libs/modules/knowledge/models/source/backend/app/api/src/lib/service/singlepage/index.ts:125-162`). При публикации подготовленного индекса Source проверяет хеш, версию файлов и попытки обработки, заменяет производные Chunk и их связи внутри транзакции (`:317-348,392-467,534-603` того же файла). Удаление агрегата сохраняет оригинальные Files (`:469-493`).
- `createKnowledgeServices()` строит граф на эффективных публичных классах и принимает специально предоставленные зависимости (`libs/modules/knowledge/backend/app/api/src/lib/composition/index.ts:33-79`). Транзакционная композиция создаёт дочернюю assembly и копии репозиториев и сервисов в одном tx (`libs/modules/knowledge/backend/app/api/src/lib/composition/source.ts:32-65,95-140`). `withRepository()` копирует прототип исходного экземпляра, поэтому у транзакционного экземпляра доступны методы Startup (`libs/shared/backend/api/src/lib/service/crud/index.ts:59-90`).
- Чтение Knowledge по разрешённому профилю и работа с документами в AI Chat проходят через область доступа, которую определяет RBAC. Source отвечает за согласованное хранение и индексирование (`libs/modules/knowledge/models/source/README.md:19-31,39-45`). Контракт поиска проверяет сохранённый и проиндексированный хеши, исключает приватные заметки из глобального поиска и поддерживает явно разрешённые sourceIds (`libs/modules/knowledge/models/source/backend/app/api/src/lib/service/singlepage/index.ts:1197-1391`).

Расположение базового класса контроллера само по себе не меняет эти правила. Их сохранение при структурном изменении проверяется через реальное поведение сервисов и публичных маршрутов, включая поля ответа, поведение поиска, отмену транзакции и consistency/cache.

### 4. Общая привязка маршрутов и зависимости

Для всех трёх моделей путь запроса устроен одинаково.

```text
SDK → /api/{module}/{entity} → apps/api/app.ts → module child App
    → DI.IController → REST handler → DI.IService → Repository → Table
```

`apps/api/app.ts:31,40,44-60,125-146` собирает CRM и Knowledge, регистрирует Consistency, observer, revalidation, RBAC, record access, разбор query и при соответствующем ENV HTTP cache, затем вызывает `mountApiModules`. `libs/shared/backend/api/src/lib/app/module/index.ts:28-37,49-76,107-128` монтирует дочерние приложения через owner bootstrap и регистрирует маршруты записей. `libs/shared/backend/api/src/lib/app/default/index.ts:22-43,57-66` внедряет Controller по токену и устанавливает его middleware и обработчики.

У стандартного `RESTController` зарегистрированы `GET /`, `GET /count`, `GET /:uuid`, `POST /`, `POST /bulk`, `POST /find-or-create`, `PATCH /bulk`, `PATCH /:uuid`, `DELETE /:uuid`. Привязка метода и пути находится в `libs/shared/backend/api/src/lib/controllers/rest/index.ts:31-79`, реализация через общие handler-классы — `:86-101,128-153`. Проектные исключения у других контроллеров могут иметь иной набор маршрутов, включая read-only API.

По `.agents/contracts/engineering/backend-code-style.md:10-17,124-128` Controller привязывает HTTP, middleware и handler; Service выбирает записи и координирует бизнес-операцию; Repository отвечает за запросы и атомарную запись. Порядок зависимостей подтверждён в `.agents/contracts/engineering/module-dependencies.md:7-30,42-82`: RBAC выше CRM и Knowledge; CRM выше Knowledge; Knowledge выше Notification, File Storage и Broadcast. Слой `startup` внутри пакета принадлежит тому же модулю и сохраняет этот порядок. Эта форма наследования действует во всех модулях независимо от бизнес-модуля `libs/modules/startup`.

### 5. Инвентарь общей структуры #108

Для статической проверки перечислены файлы `libs/modules/*/{models,relations}/*/backend/app/api/src/lib/bootstrap.ts` из индекса Git через `git ls-files`. Для каждой сущности проверено наличие корневых файлов и обоих внутренних `index.ts` у Controller и Service; проверены импорт из публичного корня в bootstrap, DI-привязка, реэкспорт из `./startup`, наследование от импорта `../singlepage`, декоратор и явный импорт `reflect-metadata`. Подсчёт 213 сущностей и разбиение 161/52 независимо воспроизведены. Модульные приложения и инфраструктура в статистику моделей и relations не входят. В перечне указаны пути сущностей относительно `libs/modules/`. Искомый файл находится в `backend/app/api/src/lib/` каждой сущности.

| Модуль | Всего сущностей | Controller с обоими слоями | `controller/index.ts` без слоёв | `controller.ts` |
| --- | ---: | ---: | ---: | ---: |
| agent | 2 | 2 | 0 | 0 |
| analytic | 2 | 2 | 0 | 0 |
| billing | 13 | 10 | 0 | 3 |
| blog | 11 | 9 | 2 | 0 |
| broadcast | 3 | 3 | 0 | 0 |
| crm | 21 | 11 | 2 | 8 |
| ecommerce | 46 | 28 | 1 | 17 |
| file-storage | 3 | 3 | 0 | 0 |
| host | 11 | 11 | 0 | 0 |
| knowledge | 4 | 0 | 4 | 0 |
| notification | 6 | 6 | 0 | 0 |
| rbac | 33 | 24 | 1 | 8 |
| social | 37 | 31 | 0 | 6 |
| startup | 1 | 1 | 0 | 0 |
| website-builder | 20 | 20 | 0 | 0 |
| **Всего** | **213** | **161** | **10** | **42** |

Группа `controller/index.ts`, 10 сущностей:

- `blog/models/article` (отдельная #364)
- `blog/relations/categories-to-website-builder-module-widgets`
- `crm/models/step` (предмет #365)
- `crm/relations/steps-to-inputs`
- `ecommerce/relations/categories-to-website-builder-module-widgets`
- `knowledge/models/chunk` (предмет #365)
- `knowledge/models/source` (предмет #365)
- `knowledge/relations/sources-to-chunks`
- `knowledge/relations/sources-to-file-storage-module-files`
- `rbac/models/execution`

Группа `controller.ts`, 42 сущности:

- `billing/relations/invoices-to-transactions`
- `billing/relations/transactions-to-currencies`
- `billing/relations/transactions-to-transactions`
- `crm/models/funnel`
- `crm/models/stage`
- `crm/models/task`
- `crm/relations/funnels-to-stages`
- `crm/relations/funnels-to-tasks`
- `crm/relations/requests-to-tasks-to-stages`
- `crm/relations/tasks-to-stages`
- `crm/relations/tasks-to-tasks`
- `ecommerce/relations/orders-to-billing-module-payment-intents-to-billing-module-wallets`
- `ecommerce/relations/orders-to-billing-module-payment-intents-to-orders-to-products`
- `ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-billing-module-wallets`
- `ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-products-to-attributes`
- `ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-products`
- `ecommerce/relations/orders-to-crm-module-tasks-to-stages`
- `ecommerce/relations/orders-to-crm-module-tasks`
- `ecommerce/relations/orders-to-file-storage-module-files-to-crm-module-tasks-to-stages`
- `ecommerce/relations/orders-to-products-to-billing-module-transactions`
- `ecommerce/relations/orders-to-products-to-orders-to-products`
- `ecommerce/relations/orders-to-products-to-stores-to-products`
- `ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-currencies`
- `ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-transactions`
- `ecommerce/relations/stores-to-crm-module-funnels`
- `ecommerce/relations/stores-to-products-to-crm-module-funnels`
- `ecommerce/relations/stores-to-products-to-crm-module-tasks-to-stages`
- `ecommerce/relations/stores-to-products-to-crm-module-tasks`
- `rbac/relations/executions-to-billing-module-transactions`
- `rbac/relations/executions-to-crm-module-tasks-to-stages`
- `rbac/relations/executions-to-social-module-messages`
- `rbac/relations/subjects-to-billing-module-transactions`
- `rbac/relations/subjects-to-crm-module-tasks`
- `rbac/relations/subjects-to-ecommerce-module-stores-to-subjects`
- `rbac/relations/subjects-to-executions`
- `rbac/relations/subjects-to-social-module-chats`
- `social/relations/actions-to-crm-module-tasks-to-stages`
- `social/relations/chats-to-crm-module-tasks`
- `social/relations/chats-to-ecommerce-module-orders`
- `social/relations/profiles-to-knowledge-module-sources-to-ecommerce-module-stores-to-products`
- `social/relations/profiles-to-knowledge-module-sources-to-ecommerce-module-stores`
- `social/relations/profiles-to-knowledge-module-sources-to-threads`

У всех 52 плоских Controller есть `reflect-metadata` и `@injectable()`. У пяти сущностей со слоями базовый `controller/singlepage/index.ts` не содержит явного импорта `reflect-metadata`: `billing/models/transaction`, `billing/models/wallet`, `billing/relations/transactions-to-wallets`, `billing/relations/wallets-to-currencies`, `rbac/relations/subjects-to-billing-module-wallets`. Для `service/singlepage/index.ts` те же пять и `rbac/models/execution`. Во всех этих случаях соответствующий Startup импортирует `reflect-metadata`. Это отдельно зафиксированное буквальное расхождение с #108, отказ DI в runtime не установлен. Пример: `libs/modules/billing/models/transaction/backend/app/api/src/lib/controller/singlepage/index.ts:8`, `controller/startup/index.ts:1`, `libs/modules/rbac/models/execution/backend/app/api/src/lib/service/singlepage/index.ts:155`, `service/startup/index.ts:1`.

#### Влияние структуры на Admin V2 при переносе других relations

`declaresCrudRoutes()` читает `controller.ts`, `controller/singlepage/index.ts` и `controller/startup/index.ts`. Корневой `controller/index.ts` в этом списке отсутствует. Класс `RESTController` распознаётся как CRUD, явные `httpRoutes` проверяются по набору методов. `hasRelationForm()` дополнительно требует `admin-v2-form` и операции SDK create/update/delete (`tools/runtime/admin-relation-catalog.ts:578-665`).

У пяти relations из группы корневого `controller/index.ts` уже объявлены CRUD-контроллеры и зарегистрированы варианты `admin-v2-form`:

| Relation | Строка `frontend/component/src/lib/singlepage/variants.ts` |
| --- | ---: |
| `blog/relations/categories-to-website-builder-module-widgets` | 23 |
| `crm/relations/steps-to-inputs` | 22 |
| `ecommerce/relations/categories-to-website-builder-module-widgets` | 23 |
| `knowledge/relations/sources-to-chunks` | 21 |
| `knowledge/relations/sources-to-file-storage-module-files` | 21 |

У текущих таблиц этих relations отсутствует `renderForm` в `libs/modules/{blog,crm,ecommerce,knowledge}/frontend/component/src/lib/admin-v2/relations/singlepage.tsx` (Blog: 41-43, CRM: 58, Ecommerce: 96-99, Knowledge: 17-20). При последующем переносе класса в Singlepage статический detector увидит CRUD, что может добавить форму в generated bindings (`tools/runtime/admin-relation-catalog.ts:699-717`) и действия добавления, изменения или удаления в интерфейсе (`libs/shared/frontend/components/src/lib/singlepage/admin-v2/table/relations.tsx:52-72,97-113`). Реальные разрешения сервера следует проверять отдельно. Тест сравнения генерации и файлов уже существует (`tools/runtime/admin-relation-catalog.test.ts:13-20`). Это влияние других relations из общего инвентаря. Три рассматриваемых в #365 ресурса являются моделями, поэтому этот конкретный detector их формы не определяет (`tools/runtime/admin-relation-catalog.ts:644-648,685-693`).

### 6. Generator, smoke и действующие проверки

Актуальные шаблоны Nx находятся в двух каталогах.

- `tools/plugins/sps-generator-plugin/src/coder/root/libs/modules/[module]/models/[model]/backend/app/api/files/src/lib/`
- `tools/plugins/sps-generator-plugin/src/coder/root/libs/modules/[module]/relations/[relation]/backend/app/api/files/src/lib/`

| Template (от каждого из префиксов) | Что создаёт |
| --- | --- |
| `controller/index.ts.template:1` | Публичный экспорт Startup |
| `controller/singlepage/index.ts.template:1-10` | RESTController, `reflect-metadata`, `@injectable()`, `@injectFromBase()` |
| `controller/startup/index.ts.template:1-12` | Наследует `../singlepage`, явно внедряет эффективный Service |
| `service/index.ts.template:1` | Публичный экспорт Startup |
| `service/singlepage/index.ts.template:1-13` | CRUDService, тип таблицы, эффективный реестр модулей |
| `service/startup/index.ts.template:1-7` | Наследует `../singlepage` с обоими декораторами |
| `bootstrap.ts.template:10-24` | Публичные импорты, DI-биндинги, фабрика `serviceBootstrap` |

Генераторы зарегистрированы в `tools/plugins/sps-generator-plugin/generators.json:18-36`. При повторном создании существующего backend API пакета его Coder синхронизирует реестры и завершает операцию до применения шаблонов (`tools/plugins/sps-generator-plugin/src/coder/root/libs/modules/[module]/models/[model]/backend/app/api/Coder.ts:70-76` и `tools/plugins/sps-generator-plugin/src/coder/root/libs/modules/[module]/relations/[relation]/backend/app/api/Coder.ts:72-78`). Причина появления исходных пропусков в #365 не установлена. Нынешние шаблоны соответствуют #108 по чтению кода.

| Проверка | Реальное покрытие, прочитанное в коде |
| --- | --- |
| Готовые smoke/unit tests генератора, `@sps/sps-generator-plugin:jest:test` (`tools/plugins/sps-generator-plugin/project.json:2,7-9`) | `src/generators/model/generator.spec.ts:17-19,37-92` создаёт модель в виртуальном Nx tree и проверяет текст всех шести файлов слоёв и bootstrap. `src/generators/relation/generator.spec.ts:33-64` проверяет генерацию связи и Service bootstrap, отдельных утверждений о слоях Controller и декораторах нет. |
| `tools/plugins/sps-generator-plugin/src/utils/service-registries/index.spec.ts:83-124,126-182` | Проверяет типы вызова методов Startup Service и ограничения dependency order, включая генерацию сущностей. |
| `libs/shared/backend/api/src/lib/app/bootstrap.spec.ts:39-61,86-132` | Проверяет, что HTTP получает тот же экземпляр Service, что и прямой вызов, включая scoped service overrides. |
| `libs/shared/backend/api/src/lib/controllers/rest/index.spec.ts:50,298-330` | Проверяет общий RESTController, в том числе сохранение набора middleware и маршрутов при заданном списке. |
| `apps/api/specs/integration/commerce-checkout.integration.spec.ts:236-254` | Существующий пример различимого Startup override обработчика `/check`: HTTP-ответ содержит `project-check`. Пример другого модуля. |
| `tools/agents/code-placement.mjs:5-13,61-67` | Обнаруживает соседство одноимённых файлов и папок. Плоские контроллеры проходят эту проверку. |
| `tools/dev/audit-controller-read-self-http.sh:4-8,16-24` | Ищет обращения через собственный server SDK из backend-контроллеров. Glob `controller/**/*.ts` пропускает 42 `controller.ts`. |
| `tools/agents/module-dependencies.mjs:4,6-13` | Анализатор порядка и направления импортов. |

Отдельного smoke target для runtime проверки структуры всех Controller/Service и автоматического guard для пропуска слоя или неверного корневого экспорта среди изученных команд не найдено. Существующий model smoke обнаруживает регрессию у новой модели, а общая проверка структуры #108 остаётся самостоятельным критерием #365. Проверки текста сгенерированных файлов также не подтверждают фактический выбор класса Inversify.

### 7. Состояние тестов затронутых моделей

| Существующий тест | Что проверяет |
| --- | --- |
| `apps/api/specs/integration/crm-submission.integration.spec.ts:35-61` | Создание Step в транзакции через эффективный Service, связывание Form и Input. |
| `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/crm/form/request.integration.spec.ts:68-106` | Секции и поля с заданным порядком, отказ чужого Step, Input и Option. |
| `libs/modules/knowledge/backend/app/api/src/lib/composition.spec.ts:18-44,288-334` | Эффективные Source и Chunk в `/status` через module bootstrap, собственный граф транзакционных и File зависимостей. |
| `libs/modules/knowledge/backend/app/api/src/lib/composition.integration.spec.ts:464-618` | HTTP Source CRUD, прогретый кэш и изменения связанных ресурсов. Контроллер создаётся непосредственно в тесте, поэтому выбор его через реальный bootstrap остаётся непроверенным этим сценарием. |
| `libs/modules/knowledge/backend/app/api/src/lib/composition.integration.spec.ts:852-874` | Startup Source.create добавляет различимое описание через `findOrCreate` внутри транзакции; сохранённое описание проверяется. |
| `libs/modules/knowledge/backend/app/api/src/lib/composition.integration.spec.ts:995-1159` | Область источников, приватность, актуальность чанков и откат при ошибке замены. |
| `libs/modules/knowledge/backend/app/api/src/lib/indexer/index.spec.ts:37-193` | Dedup, retry и публикация с проверкой версии. |

Три проектных субагента независимо изучили код (`gpt-6.2-sol`, `xhigh`) по CRM, Knowledge и общей структуре. Выполнены следующие лёгкие команды:

| Команда | Наблюдавшийся результат |
| --- | --- |
| `git rev-parse --show-toplevel`, `git status --short --branch`, `git rev-parse main` | Выделенный checkout `ee09`, чистый при старте detached HEAD, совпадает с локальным main. |
| `git ls-files` + обход bootstrap и публичных файлов | 213 сущностей, 213/213 Service, 161/213 Controller, список 52 пропусков. |
| `git ls-tree -r --name-only 199b62537d2416694c74763bced51e28a9c219ea` по трём моделям | На исходной ревизии ticket присутствовали только корневые `index.ts` в каждом из шести каталогов controller/service. |
| `node --test tools/agents/code-placement.test.mjs` | 4 из 4 тестов прошли. |
| `node tools/agents/code-placement.mjs` | Exit 0, одноимённых соседних файлов/директорий не найдено. |
| `bash tools/dev/audit-controller-read-self-http.sh` | Exit 0 (выполнен субагентом), охват указан в разделе 6. |
| `npm run check:module-dependencies` | Exit 1, `ERR_MODULE_NOT_FOUND` для `typescript`, зависимостей в checkout нет. |

`node_modules` отсутствует. Установленные локально Node 24.11.0 и Bun 1.3.6 не достигают заявленных в репозитории требований (Node `^24.15.0`, Bun 1.4.5 в `package.json:140,313-315`, Bun 1.4.4 в README). Существующие Jest/Nx generator, SDK/DI runtime, PostgreSQL и HTTP integration tests прочитаны, запуск в данной сессии не выполнен. База и локальные серверы не использовались. Исторические результаты приведены с указанием исходной ревизии.

### 8. Расширенный аудит всего SPS

Область расширена после подтверждения оператором примера Blog Article. Для каждого пакета проверены физические файлы Singlepage/Startup и способ, которым потребитель получает итоговую реализацию. Исходная задача GitHub #365 по-прежнему описывает Controller и Service. Дополнение описывает источники и ограничения для границ, закреплённых в карточке #365.

[Полный инвентарь слоёв Singlepage и Startup](ISSUE-365-inheritance-inventory.md) содержит матрицу всех 213 активных API-сущностей и четыре сохранившихся каталога миграций старых связей, перечень всех 290 вложенных файлов Controller/Service без пары, дополнительную DI-конфигурацию, middleware, модельные контракты, схемы, 15 модулей, shared/provider packages, приложения, Studio и инструменты. Инвентарь также различает существующий плоский код, частичное наследование, отсутствие самого пакета и отдельную принадлежность тестов, данных и миграций.

#### Backend App, Repository, Configuration, Bootstrap

В текущем дереве все 213 `app.ts` наследуют общий `DefaultApp` и имеют пустое тело класса. У 209 тип задаётся через `Table.$inferSelect`, у трёх используется `ISelectSchema` (Broadcast ChannelsToMessages, Knowledge Source, RBAC Action), у Billing Transaction — `ITransactionDetails`. Это видно, например, в `libs/modules/blog/models/article/backend/app/api/src/lib/app.ts:1-8`. Все 213 `configuration.ts` наследуют `ParentConfiguration`, а также задают реальные настройки схемы, маршрута записи, dump и seed (`libs/modules/blog/models/article/backend/app/api/src/lib/configuration.ts:14-48`, `libs/shared/backend/api/src/lib/configuration/index.ts:53-78`, `repository/database/index.ts:112-125`).

Из 213 Repository 210 находятся в `repository.ts`, три в `repository/index.ts` (Broadcast Channel, Host Page и Website Builder Widget). Все наследуют `DatabaseRepository`, 145 имеют пустое тело класса и 68 содержат дополнительную реализацию. Например, Repository Article блокирует запись через `SELECT ... FOR UPDATE`, а Service использует его в транзакции удаления (`libs/modules/blog/models/article/backend/app/api/src/lib/repository.ts:12-23`, `service/singlepage/index.ts:22-31`). В Broadcast Channel, Host Page и Website Builder Widget имеются самостоятельные дополнительные repository-классы, перечисленные в инвентаре. Это действующие места проектной специализации данных.

Все 213 bootstrap импортируют перечисленные классы по корневым путям (`libs/modules/blog/models/article/backend/app/api/src/lib/bootstrap.ts:8-24`). У корневых App, Repository, Configuration нет рабочего стандартного класса Startup. Для последующего разделения требуется проверка фактического выбора класса и вызова операции, поскольку `createAppAssembly` предоставляет динамическую подмену только Service (`libs/shared/backend/api/src/lib/app/bootstrap.ts:32-41,161-205`). 199 bootstrap имеют обычное связывание, 14 — специализированное. В инвентаре bootstrap учтён отдельно, поскольку его задача состоит в сборке классов API и DI-биндингов.

#### Вложенные backend-операции

У каждого корневого Service существует проектный класс. Возможность переопределить вложенную операцию зависит от того, какой класс импортирует и создаёт потребитель.

- В Ecommerce Order базовый Controller подключает Startup Handler `../startup/find-by-id/check` и вызывает его в `check()`. Остальные обработчики `Update`, `CheckoutAttributes`, `Quantity`, `Total`, `Extended` и другие он импортирует непосредственно из Singlepage (`libs/modules/ecommerce/models/order/backend/app/api/src/lib/controller/singlepage/index.ts:7-14,99-132`). Существующий integration test для `/check` подменяет Startup Handler и проверяет `project-check` (`apps/api/specs/integration/commerce-checkout.integration.spec.ts:247-254`).
- У базового Order Service операции `work`, `receipts`, `paymentEffects` и `walletSettlement` создаются классами Singlepage (`libs/modules/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/index.ts:35-37,116-130`), а операции quantity/total подключаются через эффективные классы внутри bootstrap (`bootstrap.ts:22-24,37-75`).
- В `rbac/models/subject/backend/app/api/src/lib/service/startup/social-module/chat/{settings,ownership}.ts` (пути от `libs/modules/`) текущие файлы Startup напрямую реэкспортируют Singlepage. У `startup/social-module/profile/ai/jev.ts:1-3` той же модели статический поиск не нашёл production-потребителя, работающего с этим наследником. Эти случаи отдельно перечислены в инвентаре.
- В некоторых операциях RBAC напрямую импортируется класс Singlepage нижнего модуля (CRM Task Stages, ecommerce Quote и Bank Pricing). Например `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/crm/task/stages.ts:26-39` наследует базовую реализацию из CRM, а `ecommerce/product/store-management/index.ts:10,191,202,205` вызывает статические методы базового Quote. Направление зависимости разрешено текущим порядком модулей, однако такой потребитель не выбирает проектный класс автоматически при появлении Startup в нижнем модуле.

Среди 237 вложенных Service-файлов Singlepage найдено 132 пары, 105 отсутствуют. Из 212 базовых файлов с классом 129 имеют класс Startup, два имеют соответствующий прямой реэкспорт и 81 не имеют отдельного Startup-файла. Среди 186 вложенных Controller-файлов Singlepage только один имеет собственную Startup-пару, у 185 нет пары, включая 179 файлов с экспортируемым классом. Общий класс в Startup позволяет переопределить доступные методы, а частным операциям, вызываемым напрямую, нужна отдельная проверка пути исполнения. В том же инвентаре отдельно видны функции, типы и вспомогательные файлы, для которых следует проверять возможность расширения через публичную операцию владельца.

#### Модульные приложения, сборка и middleware

Все 15 модульных backend API имеют плоские `app.ts`, `apps.ts`, `bootstrap.ts`, `services.ts`, `modules.ts`, `content.ts` (90 файлов, каждый путь в инвентаре). Шесть App содержат собственное расширение поведения: Agent Telegram, Billing currency configuration, File Storage public routes, Host content/route registration, Knowledge search/generation/index, RBAC access and delivery. Примеры: `libs/modules/host/backend/app/api/src/lib/app.ts:17-43,69-77`, `libs/modules/knowledge/backend/app/api/src/lib/app.ts:21-75`, `libs/modules/rbac/backend/app/api/src/lib/app.ts:39-94`. Остальные девять содержат обычный конструктор ModuleApp.

Модуль Knowledge имеет слоистый Service и эффективные MaterialService и MediaService (`libs/modules/knowledge/backend/app/api/src/lib/service/index.ts:1-5`, `materials.ts:1-2`, `media.ts:1-2`). Его остальные композиции, индексатор, embedding, generation и конфигурация плоские. Модульная composition и специальные `onActivation` должны сохранять область assembly и транзакционные границы. Из 97 локальных `service/module.ts` моделей и relations 96 помечены как сгенерированные, Funnel CRM поддерживает свой реестр вручную. Генератор реестров изменяет Singlepage базового Service и формирует публичные фабрики (`tools/plugins/sps-generator-plugin/src/utils/service-registries/index.ts:195-249,346-385,545-594`).

Четыре domain middleware-пакета (Agent Agent, FileStorage File, RBAC Execution, RBAC Subject) содержат суммарно 19 плоских реализаций. Все перечислены по файлам в приложении. Глобальные middleware `libs/middlewares` имеют 11 плоских реализаций. Для четырёх действуют проектные переопределения правил `routes`. Средства авторизации и consistency продолжают принадлежать своим существующим владельцам (`.agents/contracts/engineering/module-dependencies.md:42-82,88-94`).

#### Drizzle и SDK

У всех 213 активных database-пакетов один публичный эффективный Table и по одному `schema.ts`, `index.ts`, `config.ts`, `migrate.ts`. 76 имеют `fields/{index,singlepage,startup}.ts`, в которых Startup наследует базовые поля. Схема действительно использует результирующие fields у всех 76 (71 через spread, 5 передают поля напрямую). 137 сущностей (2 модели Billing Transaction/Wallet и 135 relations) определяют поля непосредственно в `schema.ts`. Это расходится с общим документированным правилом для изменений моделей и relations (`libs/providers/db/README.md:14-18`); шаблон relation также создаёт inline fields. У Blog Article имеются обе точки `libs/modules/blog/models/article/backend/repository/database/src/lib/fields/index.ts:1`, `fields/startup.ts:1-6`, подключение к таблице в `schema.ts:2,9-11`. Для сравнения Billing Transaction определяет поля и ограничения непосредственно в `libs/modules/billing/models/transaction/backend/repository/database/src/lib/schema.ts:7-84`.

13 реестров Constraints также имеют оба слоя и effective import. У остальных нет отдельного каталога реестра (ограничения могут быть напрямую в schema). Пример `libs/modules/social/models/chat/backend/repository/database/src/lib/schema.ts:2-15`, `constraints/startup.ts:1-10`. Миграционный журнал соответствует одной эффективной таблице с унаследованными полями. Доказательство безопасного структурного переноса полей требует проверки эффективного Drizzle schema и отсутствия непредусмотренных изменений таблиц, колонок и constraints. Миграции формируются штатными генераторами в соответствии с `AGENTS.md` и контрактом DB.

SDK model у 213 сущностей имеет плоский `src/lib/index.ts`; у двух Ecommerce Order и StoresToProducts разделены только словари подписей, остальная реализация и публичные типы в общих файлах (`libs/modules/ecommerce/models/order/sdk/model/src/lib/status.ts:1-3,35-39`, `libs/modules/ecommerce/relations/stores-to-products/sdk/model/src/lib/price-formula-parameters.ts:1-3,125-127`). SDK client у 165 сущностей реализует расширение через `src/lib/index.ts` → Startup → spread parentApi из Singlepage; 48 представляют плоский custom entrypoint. Server SDK у 165 имеет слои, у 31 плоский, у 17 отсутствует. Последние часто представляют административные read-only routes, например `libs/modules/crm/models/task/sdk/client/index.ts:1-14`. Полный перечень различает физическое отсутствие пакета и отсутствие наследования в существующем SDK. Knowledge модульный SDK для search/indexing/generation также плоский во всех трёх пакетах `libs/modules/knowledge/sdk/{model,client,server}`.

#### Frontend, Markdown и Studio

У 185 компонентов моделей и relations имеются оба слоя, итоговый registry и объединение пропсов. У 28 активных relations нет `frontend/component`. Для них интерфейс иногда композируется модульным Admin V2. Присутствие компонента и наличие точки расширения учитываются раздельно. Все 213 Markdown-пакетов моделей и relations имеют оба registry. Их публичный экспорт собирается через `defineMarkdownModel`/`defineMarkdownRelation` из обоих слоёв. Четыре варианта UI-компонентов и девять ключей сохранённых вариантов Markdown не имеют соответствующей регистрации или шаблона в Singlepage (полный перечень в инвентаре, раздел 4). Для Markdown сохранение структуры не даёт разрешения публиковать private content, policy остаётся отдельной (`.agents/contracts/engineering/frontend-components.md:179-224`).

Все 15 модульных UI-пакетов используют плоские композиции и поддерживают необязательное проектное расширение Admin V2 relation registry. У всех сейчас есть `admin-v2/relations/singlepage.tsx`, при этом Startup registry отсутствует. `tools/runtime/admin-relation-catalog.ts:757-770` генерирует экспорт Singlepage при отсутствии такого файла и объединяет оба слоя при его появлении. Пять модулей имеют также `metadata.ts`, optional `startup-metadata.ts` сейчас отсутствует. Полный список всех 439 каталогов точек входа модульных UI-композиций приведён в инвентаре.

Studio содержит 65 двухслойных модельных/component registries, включая четыре Studio-only. Из 67 production models шесть отсутствуют в Studio: Billing Transaction/Wallet, CRM Funnel/Stage/Task, RBAC Execution. Инвентарь `apps/studio/inventory/modules.generated.json:4-10` фиксирует старые 61 production models; коллектор `tools/studio/design-system/inventory.ts:307-309,351-375` включает все нынешние модели, validator `tools/studio/design-system/validate.ts:380-387` предусматривает диагностику отсутствующих директорий. Workspace имеет 11 именованных пар слоёв для документов, дизайна, продуктового каталога, стилей и индексов. Их фактический состав и односторонние preview/assets/fixtures указаны в инвентаре.

#### За пределами business modules

В [инвентаре, разделах 5–8](ISSUE-365-inheritance-inventory.md#5-общие-библиотеки-и-middleware-вне-доменных-модулей) перечислены все 20 shared packages, три provider packages, 11 глобальных middleware, девять приложений, десять каталогов tools и 28 односторонних групп имён слоёв. Общие базовые классы и инфраструктурные адаптеры являются прямыми primitives SPS: собственные классы бизнес-модулей расширяют их и используют проектные слои. `libs/shared/frontend/components/src/lib/index.ts:1` экспортирует только Singlepage; `libs/shared/utils/src/index.ts:31` также напрямую экспортирует `ai-response-text/singlepage`. В internationalization project override действует через `startup.ts`, а база лежит в `index.ts:3-27` без отдельного Singlepage-файла. Эти формы следует учитывать при общем требовании владельца и обсуждении того, какие самостоятельные точки расширения должны стать обязательными.

Две обнаруженные прикладные точки, где проектные изменения сейчас затрагивают плоские реализации: Telegram App/Controller (`apps/telegram/src/lib/app.ts:10-29`, `controller.ts:1-26`) и Host theme/fonts. Документация Host прямо описывает замену шрифтов в `styles/fonts/{Default,Primary}` и изменение семантических переменных через preset/theme (`apps/host/README.md:32-49`). В LLM отдельные слои применяются через GatewayService и проектную фабрику (`apps/llm/startup/service.py:1-34`), четыре базовых Python-модуля не имеют одноимённых Startup-файлов. Отдельно учтены плоские прикладные composition roots API, MCP, OpenAPI и различные Host route entrypoints. Их роль и точные пути находятся в приложении.

#### Расширенная проверка генератора

У модели и relation App, Repository и Configuration генерируются плоскими файлами `app.ts.template:1-8`, `repository.ts.template:1-8`, `configuration.ts.template` внутри соответствующих `backend/app/api/files/src/lib/`. Модульный `backend/app/api/files/src/lib/app.ts.template:1-19` также плоский. Следовательно, исправление только существующих сущностей оставило бы текущую форму у следующей генерации.

Шаблон модели DB читает effective `fields` в `schema.ts.template:2,9-11`, `fields/index.ts.template:1` экспортирует Startup; Startup объединяет parent fields (`fields/startup.ts.template:1-6`). Шаблон relation `tools/plugins/sps-generator-plugin/src/coder/root/libs/modules/[module]/relations/[relation]/backend/repository/database/files/src/lib/schema.ts.template:10-25` задаёт поля inline. У моделей и relations `sdk/model/files/src/lib/index.ts.template:1-23` плоский контракт модели.

У model server SDK шаблон `tools/plugins/sps-generator-plugin/src/coder/root/libs/modules/[module]/models/[model]/sdk/server/files/src/lib/singlepage/singlepage.ts.template` находится внутри папки Singlepage, а `startup/index.ts.template:1-5` импортирует `../singlepage`. В существующих model SDK server есть `singlepage/index.ts`. В Coder используется прямой `generateFiles` без явной постобработки имени (`sdk/server/Coder.ts:41-59`, `tools/plugins/sps-generator-plugin/src/utils/create-sps-ts-library/index.ts:18-32`). Это статически обнаруженный разрыв имени файла в шаблоне, требующий smoke генерации и проверки module resolution. Relation server шаблон использует `singlepage/index.ts.template`.

Публичные registries frontend generator сливают Singlepage и Startup, типы пропсов исключают переопределённые базовые ключи. Markdown generator создаёт оба layer registries и scaffolds saved SDK keys программно (`tools/plugins/sps-generator-plugin/src/utils/service-registries/markdown/index.ts:33-45,53-83,116-154`). Проектный Admin V2 registry имеет отдельное optional Startup расширение. Поэтому требование об обязательности пары должно учитываться для каждого существующего генератора и фактического потребителя, а не только по наличию папок.

При переносе FK генератор frontend-варианта для связи также зависит от расположения полей. Без явно переданных концов он ищет импорты моделей только в `schema.ts` и затем выводит имена из названия связи (`tools/plugins/sps-generator-plugin/src/generators/frontend-component-variant/generator.ts:147-181`). Генератор реестра сервисов читает ссылки как из `schema.ts`, так и из `fields/singlepage.ts` (`tools/plugins/sps-generator-plugin/src/utils/service-registries/index.ts:80-102`). Каталог Studio читает `fields/startup.ts`, если файл существует (`tools/studio/design-system/catalog.ts:541-544`).

Отдельный `schema-field` принимает имя модели и передаёт слой операции (`tools/plugins/sps-generator-plugin/src/generators/schema-field/generator.ts:17-24,32-46`). В конечном `tools/plugins/sps-generator-plugin/src/coder/root/libs/modules/[module]/models/[model]/backend/repository/database/Coder.ts:211-257` оба тела добавления и удаления поля закомментированы. Успешное завершение этой команды само по себе не подтверждает появление поля. [План проверок генераторов и полей](../../plans/singlepagestartup/ISSUE-365.md)

#### Проверки дополнения и условия дальнейшего решения

- Статический обход выполнен тремя проектными субагентами (`gpt-6.2-sol/xhigh`) и независимо воспроизведён для 213 сущностей. Все результаты по основным и вложенным типам сопоставлены с Git tree, полного runtime-подтверждения на этом checkout нет.
- `python3 -B apps/llm/tests/test_startup_catalog.py` в работе субагента завершился успешно (2 из 2 тестов), что подтверждает зарегистрированный сценарий startup catalog Python. Gateway integration не запускался.
- Nx/Jest generator, полномасштабные frontend, TypeScript, PostgreSQL и HTTP checks не выполнены из-за отсутствия `node_modules`. Структурные находки, включая разрывы registration и шаблона, установлены статически. Нынешние выводы не устанавливают наличие ошибки при выполнении каждого ресурса.
- Для дальнейшего распределения работ по задачам учтены 691 основных классов, 290 вложенных файлов, 137 DB fields, SDK, 15 модульных композиций, отсутствующие frontend/Studio scaffolds и инфраструктурные точки расширения из инвентаря. Классы, активные endpoint и структурные файлы учитываются по своей роли, чтобы сохранить один эффективный Table, публичные импорты, DI injection/activation, обработчики, права, транзакции, cache и генерацию.

### 9. Уточнение границ наследования App, Configuration, Repository и SDK Model

У моделей и связей точки Startup нужны в Controller/Service, полях Drizzle, существующих SDK Client/Server и списках вариантов SDK Model. App, Configuration и Repository остаются едиными. Действующие реестры frontend-компонентов и Markdown участвуют в проверке потребителей. См. [согласованный объём #365](../../tickets/singlepagestartup/ISSUE-365.md#согласованный-объём-365).

#### 9.1. Вердикт по основным backend-классам

| Часть | Наблюдаемое состояние | Архитектурный вердикт |
| --- | --- | --- |
| Entity App | 213 пустых наследников `DefaultApp` | Единый App, effective Controller подключает проектные маршруты и middleware. |
| Configuration | 213 классов, все передают effective Table и Zod schemas | Единый Configuration. Отдельная проектная настройка имеет смысл при подтверждённой потребности менять собственную политику dump/seed. |
| Repository | 213 без SP/ST, 145 пустых и 68 с дополнительными методами | Единый Repository, работающий с эффективной схемой. Самостоятельная точка расширения конкретного SQL-метода обоснована, если возникнет отдельная проектная операция хранения. |
| Bootstrap | 213 плоских DI-композиций | Публичная точка сборки effective зависимостей. |
| Controller/Service | 52 корневых Controller без слоёв, 213 Service с обоими слоями, вложенные операции описаны в разделе 8 | Singlepage/Startup обязателен для этих проектных классов и доступных переопределяемых операций. |
| Drizzle fields | 76 слоистых, 137 inline | Singlepage/Startup для всех определений полей. |
| Drizzle constraints | 13 существующих registries с обоими слоями, остальные либо inline, либо без отдельной коллекции | Расширяемый набор ограничений сохраняет единый effective Table; существующие правила и их физический смысл должны сохраниться. |
| SDK Model | Все 213 root contracts плоские | Один публичный контракт модели, связанный с эффективной DB-схемой. Отдельно наследуется список `variants` там, где он нужен. |
| SDK client/server | 165+165 слоистых, 48+31 плоских; 17 server packages отсутствуют | Singlepage/Startup обязателен у существующей SDK-реализации. Отсутствующие пакеты учитываются отдельно по необходимости server-read. |
| Frontend component / Markdown | 185/213 component и 213/213 Markdown пакетов имеют слои | Существующий механизм наследования сохраняется; недостающие регистрации и физически отсутствующие пакеты остаются отдельными случаями. |

**App.** Все 213 entity App уже наследуют общую реализацию запуска HTTP. `DefaultApp` получает `DI.IController` и монтирует `controller.httpRoutes` вместе с их middleware (`libs/shared/backend/api/src/lib/app/default/index.ts:22-42,57-67`). Следовательно, проектная замена Controller уже меняет маршруты через обычную DI-сборку. Пустой Startup App продублировал бы точку класса без дополнительной возможности для существующего поведения. Модульные App, включая шесть с собственной реализацией из раздела 8, являются композициями модульной функциональности. Их текущие проектные потребности не установлены; необходимость отдельного расширения на этом уровне зависит от фактического изменения способа сборки, маршрутов или транспорта.

**Configuration.** По всем 213 конфигурациям `dump.active` и `seed.active` включены вместе у 102 и выключены вместе у 111 сущностей. Интерфейс `IRepositoryConfiguration` содержит effective Table, insert/select schema, `recordRoute`, `outputSchema`, `sensitive`, условия включения, фильтры и трансформации dump/seed (`libs/shared/backend/api/src/lib/configuration/index.ts:53-78`). Это параметры конкретного владельца данных. Например, Article сопоставляет seed по slug (`libs/modules/blog/models/article/backend/app/api/src/lib/configuration.ts:21-45`). Стандартный dump/seed работает с этими параметрами в общей реализации (`libs/shared/backend/api/src/lib/repository/database/index.ts:762-846,874-951`). Возможная индивидуальная политика переноса записей — основание для точечного проекта расширения конфигурации. Исключения учётных данных, локальных прав и приватного контента остаются общими правилами безопасности соответствующих ресурсов. Существующий контракт из `AGENTS.md` возлагает export/import на конфигурацию владельца. Текущего подтверждённого случая, требующего массового разделения Configuration, в framework не найдено.

**Repository.** Повторная проверка `git ls-files` по всем проектным путям `repository/{singlepage,startup}` дала ноль совпадений; для действующих моделей и relations существуют 210 `repository.ts` и три `repository/index.ts`. У 68 Repository есть специфические SQL-операции. В них изучены блокировки и транзакции, ACL, joins, projections, поиск, очередь и правила seed. Индивидуальных проектных UUID, доменов или настроек в их реализациях не обнаружено. Например, Repository Article блокирует строку при удалении, RBAC RolesToPermissions обеспечивает согласованность прав при dump, Repository Source скрывает служебные поля. Это правила хранения и целостности общего приложения. Контракт `.agents/contracts/engineering/backend-code-style.md:120-128` назначает выбираемые бизнес-правила и вычисления владеющему Service, который уже допускает Startup override, а запросы и атомарные записи — Repository.

Добавление поля в Startup DB автоматически поступает в обычную цепочку хранения:

```text
fields/singlepage.ts → fields/startup.ts → fields/index.ts
    → schema.ts (один Table) → database/index.ts (Zod + inferred types)
    → Configuration → DatabaseRepository → CRUDService → SDK
```

Так устроен Blog Article (`libs/modules/blog/models/article/backend/repository/database/src/lib/fields/startup.ts:1-6`, `fields/index.ts:1`, `schema.ts:2,9-11`, `index.ts:7-23`). В общем Repository конструктор выбирает эффективную `configuration.repository.Table` и схемы (`libs/shared/backend/api/src/lib/repository/database/index.ts:112-125`), динамически берёт колонки таблицы (`:235-244`), строит запрос и проверяет схему ответа (`:328-364`), парсит данные и выполняет запись (`:475-514,714-725`). Поэтому стандартные сохраняемые поля и фильтры доступны через эффективный Table. Для публичной бизнес-операции с новым правилом используется Startup Service. При добавлении приватного или производного поля следует отдельно проверить публичную схему и проекции, поскольку не все custom DTO возвращают полную таблицу. Например, Identity исключает приватные поля (`libs/modules/rbac/models/identity/backend/repository/database/src/lib/index.ts:9-15`), Source исключает `indexAttempts` (`libs/modules/knowledge/models/source/backend/repository/database/src/lib/index.ts:5-12`).

Существующий узкий механизм расширения Repository без отдельной пары классов — File CommerceReceiptGuard, настраиваемый File Service. Repository выбирает guard при чтении (`libs/modules/file-storage/models/file/backend/app/api/src/lib/repository.ts:28-39,72-88`), эффективный Service принимает его (`service/singlepage/index.ts:105-123`), а вышестоящий Ecommerce Order bootstrap устанавливает функцию (`libs/modules/ecommerce/models/order/backend/app/api/src/lib/bootstrap.ts:76-84`). Это сохраняет разрешённое направление зависимостей и правило, что FileStorage отвечает за хранение. `withRepository()` сохраняет прототип и assembly при транзакционном клонировании (`libs/shared/backend/api/src/lib/service/crud/index.ts:59-90`).

На вопрос, достаточно ли деления схемы для Repository, ответ положительный для обычного расширения модели полями/ограничениями и штатного CRUD через текущие схемы. Если когда-либо появится проектная операция с новым специфическим SQL, её место по архитектуре остаётся в Repository с явным способом внедрения в эффективный Service. Доказательств, что все существующие Repository требуют для этого Startup-класс, нет; дочерние checkout в текущем исследовании не изучались. Три Repository-каталога с несколькими файлами являются существующими допустимыми группировками самостоятельных реализаций. Они могут сохранять один публичный класс через `index.ts`.

#### 9.2. Drizzle — разделение полей и ограничений

В текущем tree 76 таблиц определяют поля в `fields/singlepage.ts` и `fields/startup.ts` через публичный `fields/index.ts`. Экспорт реально используется каждой эффективной таблицей. 137 таблиц без слоя — Billing Transaction и Wallet, а также 135 relations. Полный список указан колонкой Fields в разделе 1 [инвентаря](ISSUE-365-inheritance-inventory.md). Контракт `libs/providers/db/README.md:14-18` предписывает такую структуру и для models, и для relations. Model generator уже создаёт её, relation generator (`tools/plugins/sps-generator-plugin/src/coder/root/libs/modules/[module]/relations/[relation]/backend/repository/database/files/src/lib/schema.ts.template:10-25`) сохраняет inline поля.

Рекомендуемая структура хранит один эффективный Table и миграционный журнал сущности. При наличии constraints набор ограничений также остаётся вычисляемым из base и project extension; 13 существующих registries уже подключены таким образом.

```text
backend/repository/database/src/lib/
├── fields/
│   ├── singlepage.ts
│   ├── startup.ts
│   └── index.ts
├── constraints/             # когда определён отдельный набор ограничений
│   ├── singlepage.ts
│   ├── startup.ts
│   └── index.ts
├── schema.ts                # одна эффективная Table
├── index.ts                 # типы и схемы Zod
├── config.ts
├── migrate.ts
└── migrations/
```

Цель переноса текущих полей — сохранить существующие SQL-колонки, типы, defaults, индексы, foreign keys, checks и публичный DTO. У восьми сущностей из 213 нет физической колонки `variant` (перечень ниже); перенос определения полей сам по себе не требует добавления такой колонки. При реальном изменении Drizzle Table проверка проходит через owning `repository-generate` и `consistency-check`. `schema.ts` сохраняет прежнюю точку входа миграций, capture читает результирующие колонки и SDK route (`libs/shared/backend/database/config/src/lib/migrate/index.ts:35-48,107-123`, `libs/shared/backend/database/config/src/lib/migrate/capture/catalog.ts:26-46`). Для простого структурного переноса ожидается отсутствие новой DDL; исторические миграции сохраняются.

#### 9.3. SDK Model уже получает типы из наследуемого Table

Все 213 database packages вызывают `createInsertSchema(Table)` и `createSelectSchema(Table)`. У 204 из 213 SDK Model прямой публичный `IModel` берётся из DB `ISelectSchema`, у девяти имеются дополнительные/специализированные DTO. Для Blog Article это видно в `libs/modules/blog/models/article/sdk/model/src/lib/index.ts:1-6`, для Startup Widget — `libs/modules/startup/models/widget/sdk/model/src/lib/index.ts:1-6`. Новые публичные поля из эффективной Table проходят в inferred types и schemas без копии файла SDK Model. У специализированных DTO и защиты от раскрытия полей проверка соответствующей проекции остаётся обязательной. SDK Model также публикует константы путей, типы запросов и прочие вспомогательные контракты. По этой причине достаточно выделить реальную изменяемую часть `variants`, сохраняя один основной экспорт SDK Model.

`variants` — список доступных значений для потребителей, который не подменяет DB-схему или список всех UI-компонентов. Из 213 SDK Model 170 экспортируют такой массив (63 модели, 107 relations), а 43 не имеют этого объявления. Из 170 массивов 87 объявлены `as const` (readonly literal tuple), 83 — обычные изменяемые массивы `string[]`. 158 используют только строковые литералы, 11 используют локальные именованные константы, один — импортированные из DB константы и spread. Полный перечень неоднозначных случаев и отсутствующих списков сохранён в разделе 9 [инвентаря](ISSUE-365-inheritance-inventory.md#9-детализация-sdk-model-variants-и-drizzle-variant).

В Admin Article форма отдельно импортирует `variants` и `insertSchema`, использует Zod resolver для данных и массив для опций видимого select (`libs/modules/blog/models/article/frontend/component/src/lib/singlepage/admin-v2/form/ClientComponent.tsx:10,28-40,211-218`). Startup Widget использует ту же схему. Найдено 320 импортов массива из административных форм (161 legacy, 159 Admin V2), 317 превращают список в dropdown через `map`. SDK Model также используется MCP registry (`apps/mcp/lib/content-management/registry.ts:37-43,347-380,457-470`): при наличии списка descriptor показывает доступные варианты, при отсутствии использует пустой массив. Ни список MCP, ни select не создают новую бизнес-операцию; backend write валидируется действующей схемой и правилами владельца.

#### 9.4. Согласованная структура SDK Model variants

Для всех существующих 170 списков рекомендован тот же convention, что у Drizzle fields: основной `sdk/model/src/lib/index.ts` экспортирует `variants` из маленького отдельного пакета, его индекс выбирает Startup, а Startup наследует прежний список. Другие части SDK Model сохраняют действующие пути и типы.

Пример Blog Article использует каталог `libs/modules/blog/models/article/sdk/model/src/lib/`.

```text
index.ts
variants/
├── index.ts
├── singlepage.ts
└── startup.ts
```

```typescript
// variants/singlepage.ts
export const privateContentArticleVariant =
  "overview-with-private-content-default";
export const variants = [
  "hidden",
  "default",
  privateContentArticleVariant,
] as const;
```

```typescript
// variants/startup.ts — исходный нейтральный проектный слой
import { variants as parentVariants } from "./singlepage";

export const variants = parentVariants;
```

```typescript
// variants/index.ts
export { variants } from "./startup";
export { privateContentArticleVariant } from "./singlepage";

// sdk/model/src/lib/index.ts (только новый публичный reexport)
export { variants, privateContentArticleVariant } from "./variants";
```

Именованная константа Article `privatePublicationArticleVariant` остаётся в своём прежнем public contract: она не входит в исходный массив. Связанная `privateContentArticleVariant` переносится вместе со списком, сохраняя публичное имя. Это исключает обратный импорт из SDK root, который сам реэкспортирует этот пакет. Следующие 11 списков имеют схожую зависимость от констант или spread, их точные пути в инвентаре.

В дочернем проекте дополнительный ключ можно объявить в `variants/startup.ts`.

```typescript
import { variants as parentVariants } from "./singlepage";

export const variants = [...parentVariants, "case-study"] as const;
```

Пример показывает механизм расширения списка, а не утверждает существование `case-study` в SPS. Для readonly tuples `as const` сохраняет типы ключей. Для 83 существующих mutable arrays следует сохранить исходный тип, поскольку есть вызовы вроде `storeVariants.includes(store.variant)` со значением `string` (`libs/modules/rbac/models/widget/frontend/component/src/lib/singlepage/subject/me/ecommerce-module/store/settings/StoreSettingsForm.tsx:3-6,121-123`). Пустой neutral Startup может возвращать parentVariants напрямую, сохраняя порядок и тип массива. При добавлении новых ключей порядок исходных вариантов сохраняется. Намеренное исключение ранее сохранённого варианта требует проверки существующих записей и их рендереров. Для 43 специализированных контрактов без `variants` рекомендуется сохранить их интерфейс по умолчанию, а список заводить только при наличии соответствующего потребителя или проектного требования. Не следует искусственно добавлять туда `default`/`hidden` только из-за общего шаблона.

#### 9.5. Отдельный список и реально допустимые значения variant

Проверены 213 эффективных таблиц по source и последним Drizzle snapshots. 205 имеют колонку PostgreSQL `text`, восемь её не имеют. Подсчёт среди 205: 200 обычных `text NOT NULL`; одна допускает NULL (`file-storage/models/widget`); одна сужает TypeScript тип через `$type` (`crm/relations/tasks-to-stages`); три используют Drizzle `text(..., { enum })`. Ни одна эффективная колонка `variant` не объявлена как PostgreSQL enum. У 204 колонок `NOT NULL`.

170 экспортируемых SDK-списков распределяются так: 169 приходятся на таблицы с variant, один в Billing Transaction — сохранившийся список `default/hidden` при отсутствии такой колонки (`libs/modules/billing/models/transaction/sdk/model/src/lib/index.ts:91`, `backend/repository/database/src/lib/schema.ts:7-84`). У 36 отношений с физической variant-колонкой нет SDK массива, у семи оставшихся нет ни поля, ни списка. Эти исключения не подлежат заполнению условными display-вариантами по одному шаблону.

Обычный `text` и generic insert schema Article допускают новый текстовый ключ. Однако в части ресурсов variant имеет значение доменного состояния или ограниченного вида связи. Дополнительные ограничения:

- Drizzle `enum` option в Billing InvoicesToTransactions (`payment`, `wallet-deposit`, `provider-payment`), TransactionsToCurrencies (`denomination`) и CRM FunnelsToTasks (`primary`, `related`) ограничивает типы/схемы. CRM TasksToStages задаёт `.$type<TTaskStageState | "history">` и имеет собственные операции переходов состояния.
- В пяти эффективных таблицах ограничения SQL используют variant: CRM FunnelsToTasks (`schema.ts:18-21,31-41`), Ecommerce StoresToProductsToStoresToProducts (`schema.ts:41-59`), RBAC Action (`schema.ts:7,11-19`), RBAC SubjectsToIdentities (`constraints/singlepage.ts:18-31`), Social ProfilesToMessages (`schema.ts:28-38`). В RBAC Action `backend/repository/database/src/lib/index.ts:6-17` дополнительно запрещает reserved `operation` при обычном создании.
- Scoped API может предъявлять собственные требования. Например `libs/modules/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog.ts:343-347` проверяет offer `variant` через `z.enum(["default", "provider"])`. Это отражает доменный сценарий, а не только варианты отображения.

Добавление SDK-списка само по себе изменяет видимый перечень, например в форме. У обычных text-ресурсов при подключении реальной реализации проектного варианта этого может быть достаточно. У ограниченных связей требуется отдельное решение о бизнес-семантике и допустимых значениях API, Drizzle и SQL. Полный список трёх enum-сущностей, пяти CHECK, восьми сущностей без поля и 43 без массива приведён в инвентаре. Данные и права при структурном переносе сохраняются.

#### 9.6. Точки, которые должны видеть effective variants

- Все текущие административные формы и MCP registry должны по-прежнему читать экспорт `variants` из `sdk/model`. У части потребителей используется literal tuple, у других обычный `string[]`; проверка должна сохранять действующую типизацию и порядок.
- У entity UI уже есть собственный реестр компонентов и union props (`libs/modules/blog/models/article/frontend/component/src/lib/variants.ts:1-7`, `startup/variants.ts:1`, `index.tsx:1-14`). Отдельный новый сохранённый ключ должен иметь соответствующий renderer, если он участвует в отображении. Для внутренних операций и semantic variants проверяется соответствующий сервис. Реестр UI содержит также служебные варианты (`find`, admin, loading) и имеет другую обязанность.
- Статический Markdown scanner `tools/plugins/sps-generator-plugin/src/utils/service-registries/markdown/sdk-variants.ts:58-128,131-158` умеет читать относительные импорты, constants, реэкспорты и spread внутри resolver. Но входная функция `:160-170` сначала требует `constBinding(source, "variants", true)` непосредственно в SDK `index.ts`. Обычный `export { variants } from "./variants"` при нынешнем scanner вернёт пустой список. Путь resolver необходимо актуализировать с тестами на экспорт/реэкспорт, значения и spread с сохранением ошибки для реально объявленного, но неразрешимого списка; отсутствующий экспорт должен продолжать давать `[]`.
- Текущий генератор Markdown берёт SDK список и создаёт scaffold всегда в Markdown `singlepage/` (`tools/plugins/sps-generator-plugin/src/utils/service-registries/markdown/index.ts:120-144`). Для новых проектных ключей это может перенести их в framework-слой. Требуется сохранять владельца варианта и генерировать проектные scaffolds в Startup. Кроме того для opted-in public generator (`:178-191`) используется `inheritMarkdownVariants(variants, defaultPolicy)`, а helper (`libs/shared/frontend/api/src/lib/markdown/variants.ts:166-173`) наследует policy по ключам. Прямой effective список в базовой policy может автоматически распространить публичность на добавленный Startup ключ. Существующий Article registry перечисляет policy явно (`libs/modules/blog/models/article/frontend/markdown/src/lib/singlepage/variants.ts:13-31`); система публикации Markdown должна сохранять явное согласованное разрешение по владельцу слоя.
- Model/relation generator tests сейчас проверяют шаблон публичного SDK и строковые literal arrays, поэтому реэкспорт и фактическую генерацию обоих слоёв нужно верифицировать вместе с этим изменением. Шаблоны SDK Client/Server уже ориентированы на Singlepage/Startup, для model server прежнее статическое расхождение имени файла `singlepage/singlepage.ts.template` рассмотрено в разделе 8. 165 соответствующих SDK обоих типов используют существующий механизм; 48 client и 31 server имеют плоский код, 17 отсутствующих server packages требуют отдельного решения по потребителям. При переносе SDK-контракты (hooks, server methods, client/public origin, types и cache behavior) сохраняются.

#### 9.7. Степень подтверждения

Целевое исследование выполнено тремя проектными субагентами на `gpt-6.2-sol/xhigh` и сверено с live tree. Повторный поиск `git ls-files | rg '/repository/(singlepage|startup)(/|\.)'` не нашёл ни одного пути. Независимый статический подсчёт всех 213 SDK Model exports подтвердил 170 массивов и 43 отсутствующих, включая 87 readonly и 83 mutable. Подсчёт колонок 205/8 проверен по коду и текущим миграционным snapshots. Изменения App/Repository/Configuration или SDK Model не делались. Исполнение TypeScript scanner, новые generator smoke, Db/Zod persistence и HTTP/UI/MCP сценарии не запускались: отсутствуют `node_modules` и локальный `tsc`.

Границы работ подтверждены. При приёмке понадобится показать выбор Startup через штатную точку входа, сохранение типов и порядка вариантов, работу Admin и MCP, а также применение явной политики публичного Markdown. Эти проверки относятся к реализации.

## Code References

- `libs/modules/crm/models/step/backend/app/api/src/lib/controller/index.ts:1-10` — текущий Step Controller.
- `libs/modules/knowledge/models/chunk/backend/app/api/src/lib/controller/index.ts:1-10` — текущий Chunk Controller.
- `libs/modules/knowledge/models/source/backend/app/api/src/lib/controller/index.ts:1-8` — текущий Source Controller.
- `libs/modules/crm/models/input/backend/app/api/src/lib/controller/startup/index.ts:5-12` — существующий образец наследования и явной DI-инъекции.
- `libs/modules/knowledge/models/source/backend/app/api/src/lib/bootstrap.ts:19-30` — специальная конфигурация эффективного Source Service.
- `libs/shared/backend/api/src/lib/app/bootstrap.ts:161-225` — выбор DI, получение Service и запуск HTTP-приложения.
- `tools/runtime/admin-relation-catalog.ts:578-665,699-717` — связь расположения relation Controller с генерацией форм Admin V2.
- `tools/plugins/sps-generator-plugin/src/generators/model/generator.spec.ts:37-92` — действующее покрытие структуры нового ресурса.

## Architecture Documentation

Публичный импорт Controller или Service — договор с потребителями в SPS. В проектах, где изменения лежат в `startup/index.ts`, входная точка подключает проектный класс, а изменения SPS приходят в `singlepage/index.ts`. В плоских сущностях проектные расширения могли быть внесены непосредственно в `controller/index.ts` или `controller.ts`, в том числе в конструкторы, маршруты и middleware. При слиянии изменения структуры могут затронуть эти переопределения. Прежний импорт может разрешаться в иной класс, относительные пути перемещённых файлов изменятся, а переопределённый обработчик может оказаться вне DI. Текущие сведения о проектных модификациях downstream отсутствуют. Само расположение файлов не определяет API-права и бизнес-операции.

Для Service прецедент уже зарегистрирован в коммите `6e8bf49992`. Его trailer `Downstream-Impact: required` описывает адаптацию проектов, ранее менявших `service/index.ts`. Требуется перенос собственных методов, конструктора и инъекций в Startup, сохранение публичных импортов и типов Knowledge, проверка обычных маршрутов API, а для Knowledge также чата и транзакционных операций. Для аналогичных правок Controller применимость зависит от наличия соответствующих проектных файлов и частных переопределений. Требования к описанию применимости, действий и проверки будущего изменения зафиксированы в `.agents/contracts/engineering/downstream-migrations.md:16-43,59-68`. Отдельная команда `adapt-upstream` в этой работе не вызвана.

## Historical Context (from thoughts/)

- [Исходный #108](https://github.com/singlepagestartup/singlepagestartup/issues/108) зафиксировал общую форму Controller/Service в октябре 2025 года. Комментарий [#issuecomment-3414316040](https://github.com/singlepagestartup/singlepagestartup/issues/108#issuecomment-3414316040) подтвердил пример Agent.
- [#365](https://github.com/singlepagestartup/singlepagestartup/issues/365) зафиксировал пропуск на `199b62537d2416694c74763bced51e28a9c219ea`. У RBAC Action оба слоя уже были, его Startup наследовал `../singlepage`.
- `6e8bf49992` разделил девять Service, включая три исследуемых модели. В `thoughts/shared/prs/343_description.md:14-23,41` записаны исторические результаты проверки DI всех девяти Service, 26 CRM/Knowledge integration tests, HTTP и signed-in chat, а также условие адаптации дочерних проектов. Это результаты описанного там прогона.
- Историческая сводка от 18 декабря (`thoughts/shared/research/singlepagestartup/2026-12-18-issue-triage.md:89-93`) давала 212 сущностей и 52 плоских Controller. На нынешнем HEAD добавилась одна слоистая связь Host `pages-to-file-storage-module-files` в `63586ee81178c206dafae0d6e9a3047bd8bd3384`; число плоских Controller сохранилось. Старые подсчёты в `apps/api/README.md:265-272` также относятся к другой ревизии.

## Related Research

- [Исследование #416](ISSUE-416.md) — история bootstrap DI, фабрик и конфигурации графов сервисов. Текущий код проверен повторно; Knowledge Source сейчас использует `onActivation` и scoped assembly, тогда как документ описывал более раннюю композицию.
- [Триаж от 18 декабря](2026-12-18-issue-triage.md) — предыдущий подсчёт слоёв и границы #364/#365.
- [Описание PR #343](../../prs/343_description.md) — обновление Inversify, перенос оставшихся Service и исторические проверки проекта.

## Open Questions

Оставшиеся проверки относятся к совместимости будущей реализации. Границы изменений закреплены в [локальной карточке задачи](../../tickets/singlepagestartup/ISSUE-365.md#согласованный-объём-365).

1. Из 52 плоских корневых Controller в #365 исправляется 51. Blog Article Controller учитывается общей проверкой и исправляется в #364. Для пяти связей нужно сравнить доступные действия Admin V2 до и после переноса.
2. Для каждой из трёх моделей требуется демонстрация выбранного Startup Controller через настоящий owner bootstrap, включая отличимое переопределение handler и наблюдаемый HTTP-ответ. Одновременно требуется проверить отсутствие циклического импорта, корректность DI конструктора и тот же эффективный Service в прямом вызове и HTTP.
3. Необходимо актуальное свидетельство сохранения набора REST path/method, статуса, DTO, поведения обычного и bulk CRUD, `find-or-create`, RBAC/middleware и cache/consistency. Для CRM — создание и чтение Step, порядок формы, связь полей и отклонение чужого Step. Для Knowledge — приватное поле Source вне публичной схемы, штатный CRUD без embedding-запроса, транзакционные override и rollback, поиск по свежей разрешённой версии и инвалидирование кэша. Существующие тесты указаны в разделе 7.
4. Нужно подтвердить фактическую генерацию model и relation, работоспособность DI сгенерированного Startup и реакцию общей автоматической проверки на отсутствующий слой и неверный публичный экспорт. Нынешние Controller и Service templates по коду удовлетворяют форме #108. Для других типов выявлены отдельные расхождения шаблонов; актуальный запуск smoke остаётся необходимым.
5. В проектах с собственными контроллерами, репозиториями, конфигурацией и другими точками расширения неизвестно содержание overrides и использование deep imports. Доказательство совместимости зависит от их объёма, сохранения методов, constructor/injections, маршрутов, guards и поведения API. В SPS проверен стандартный публичный импорт. Дочерние проекты в текущем исследовании не проверялись.
6. Для структурного переноса полей требуется нулевая разница DDL с базовой ревизией. Для SDK требуются проверка прежних публичных импортов, типов и значений, сохранность правок Startup после повторной генерации и чтение проектного ключа Admin и MCP. Существующие ограниченные DTO/SQL и явные политики Markdown задают отдельные условия приёмки.

## Комментарий к исследованию

Research complete: `thoughts/shared/research/singlepagestartup/ISSUE-365.md`

Исследование локального `main` (`bd72383cf3`) и границы работы проверены владельцем.

- CRM Step и Knowledge Chunk/Source уже имеют оба слоя Service после `6e8bf49992`. У всех трёх Controller сохраняется один базовый класс в корневом индексе.
- Проверены 213 backend моделей и relations. 213 Service и 161 Controller имеют Singlepage/Startup. Остаются 52 Controller без слоёв, в том числе один из отдельной #364. Полный список в исследовании.
- Шаблоны Nx model и relation уже создают оба слоя Controller и Service, действующий тест модели проверяет разметку файлов. Требуются актуальная верификация Startup Controller через настоящий DI/HTTP и общая проверка структуры. Зафиксирована зависимость генерации Admin V2 от расположения пяти relation-контроллеров.
- Расширенный аудит всех частей SPS включён в `thoughts/shared/research/singlepagestartup/ISSUE-365-inheritance-inventory.md`. Найдены 213 плоских Repository, 213 Configuration и 213 App, 137 схем без слоёв полей, 185 вложенных Controller-файлов и 105 Service-файлов без собственного Startup, а также другие плоские SDK, модульные и прикладные точки. Все пути и оговорки к отсутствующим пакетам перечислены по сущностям и семействам.
- Объём #365 охватывает 51 корневой Controller, проектные обработчики и операции, 137 схем полей Drizzle, 170 списков вариантов SDK Model, 48 Client SDK и 31 Server SDK. App, Configuration и Repository остаются едиными. Шаблоны моделей и связей, распознавание реэкспорта Markdown и проверка дочерних Startup-файлов входят в критерии приёмки.
- Выполнены статический аудит структуры и проверки code placement. Проверки Nx/Jest и HTTP runtime требуют зависимостей, которых нет в выделенном checkout. Python startup catalog test прошёл 2 из 2. Приведены существующее покрытие и условия доказательства совместимости downstream.

Исследование и инвентарь опубликованы в [#365](https://github.com/singlepagestartup/singlepagestartup/issues/365#issuecomment-7891574834). Результаты реализации ведутся в [журнале](../../handoffs/singlepagestartup/ISSUE-365-progress.md).

## Дополнение по ревью #551. Где принимается решение о доступе

Срез до исправлений взят из `0eb9155bc4`. Проверка охватывает 213 активных моделей и связей. Ориентир для SDK Model задают два шаблона в `tools/plugins/sps-generator-plugin/src/coder/root/libs/modules/[module]`, внутри `models/[model]` и `relations/[relation]` это `sdk/model/files/src/lib/index.ts.template`. Они задают схему, адрес, параметры запроса и экспорт вариантов. Генератор не требует отдельной коллекции для администратора.

1. **Админка.** В исходной ветке 51 ресурс регистрировал GET коллекции `/admin-records`. У 50 есть обычный путь чтения, если список получает метаданные, а SDK запрашивает подробности по ID. Проверка роли для коллекции сама по себе не даёт разрешения на каждую строку. Отдельная проекция у `subjects-to-identities` скрывает данные провайдера. У Billing карточка квитанции собирает данные связанных записей. Список самих транзакций должен показывать и строки, у которых этих связей пока нет.
2. **Публикации.** В `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage` механизм уже существовал. `blog/article/publication-grants.ts:65` связывает роли с конкретным размещением, Widget и вложенными записями. `blog/article/private-files.ts:155` выдаёт отдельные права на размещение, данные файла и его содержимое. `ecommerce/order/proceed.ts:1012` назначает роль при исполнении заказа. При прямом назначении той же роли пользователь получает те же права. Редактору нужны структура слайдов и кнопок, проверка принадлежности дочерних записей и ссылки на файлы. Формат материала сам по себе права на чтение не даёт.
3. **Товары.** Проверка верхнего маршрута не закрывает вложенный товар, предложение магазина и дополнительные услуги. Проверять нужно как выдачу расширенных данных, так и расчёт цены, корзину и оформление. Повторный запрос с сохранённым результатом оплаты не должен оформлять новую покупку.
4. **Переписка.** Приглашение без истории ограничено датой привязки сообщения к чату на сервере. Дата из сообщения не определяет доступ. Для поддержки заказа существенны текущий продавец и покупатель. Для рабочих обсуждений существенны действующие связи с задачей и сотрудником. Выдача прежнему исполнителю постоянных прав на все исходные строки пережила бы передачу работы.
5. **Существующие данные.** В подключённой базе у всех шести товаров и шести предложений есть точечные GET. У 16 чатов и 291 сообщения их не было. Из девяти обычных, Telegram и AI-чатов только четыре имели явную связь с владельцем. Ещё пять чатов относятся к задачам и два к сотрудникам. У 38 личных файлов была связь с владельцем без GET и HEAD на содержимое. Это срез одной установки. Он не даёт основания для автоматической выдачи прав на других установках.

Обычная выборка проверяет разрешения в SQL через `libs/modules/rbac/models/subject/backend/app/api/src/lib/repository.ts:270`. Для уже собранного ответа Subject использует пакетную проверку конкретных путей через `service/singlepage/is-authorized.ts`. Обе проверки должны одинаково различать отсутствие разрешения, публичное разрешение без ролей, право через роль и корневой доступ. У административных операций разрешение без роли не открывает запись. При отзыве последней связи с ролью защищённое разрешение удаляется целиком в `service/singlepage/protected-content.ts:88`. Иначе запись стала бы публичной.

В рабочей версии общее условие чтения находится в `libs/modules/rbac/models/subject/backend/app/api/src/lib/repository.ts:271`. Пакетный запрос в том же файле использует его для всех запрошенных записей. `service/singlepage/is-authorized.ts:382` отбирает только маршруты записей. Для старых форматов `service/singlepage/record-access.ts:25` запрещает автоматическую выдачу публичного права при создании защищённой записи. При чтении вариант права не даёт.

При выгрузке роль подписки и её связь с продуктом обрабатываются отдельно. Если продукт отсутствует, переносится только роль. Это поведение проверяют тесты `libs/modules/rbac/relations/roles-to-permissions/backend/app/api/src/lib/repository.spec.ts:134,162`. Перед обновлением нужно сверить действующие назначения отдельно от наличия товара.

## Уточнение по стандартному CRUD после проверки c45a80bbbf

В той версии `libs/shared/backend/api/src/lib/controllers/rest/index.ts:170` добавлял признак `administratorOnly` у 22 моделей и 45 связей. В 41 случае контроллер вызывал обёртку с пустым массивом. Указанный признак мешал опубликовать коллекцию явным разрешением. Владелец подтвердил единый порядок для стандартных операций и исключил восстановление прав старых данных. Раздел выше описывает предыдущую редакцию.

Обычная коллекция, её счётчик и конкретная запись требуют отдельных разрешений. Зарегистрированную операцию определяет `libs/shared/backend/api/src/lib/repository/database/record-access.ts:103`. Сервис Permission сверяет точный путь в `libs/modules/rbac/models/permission/backend/app/api/src/lib/service/singlepage/index.ts:83`. Прямое разрешение без ролей делает стандартную операцию публичной. Шаблон без ролей не публикует все записи. Subject проверяет роли, включая разрешение на все пути и методы, в `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/is-authorized.ts:206,232,423`. В тестовой БД найдено точное публичное разрешение POST на связь Subject с заказом. Эту настройку нужно учитывать при проверке доступности записей.

## Единое правило для всех HTTP-методов после ревью `5e60d1297f`

В исходной ревизии middleware различал зарегистрированный CRUD и дополнительные методы. Первые обходили список исключений, вторые могли получить предыдущее решение из памяти процесса. Отдельно Subject запоминал разрешения, роли и время отзыва токена. Эти ветки находились в `libs/middlewares/src/lib/is-authorized/index.ts:61-143` и `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/is-authorized.ts:232-333` на `5e60d1297f`.

Владелец подтвердил единые правила для всех HTTP-методов.

- `libs/middlewares/src/lib/is-authorized/routes/singlepage.ts:31` исключает из повторной проверки саму авторизацию. В `libs/middlewares/src/lib/is-authorized/index.ts:53-79` остальные пути проходят через один вызов SDK, включая запрос с внутренним ключом. Обработчик Subject проверяет ключ в `libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/authentication/is-authorized/index.ts:22-36`.
- `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/index.ts:564-567` использует снимок Consistency для одного решения. В `is-authorized.ts:42,107,179` проверяются токен, разрешение и назначения ролей. В `libs/modules/rbac/models/permission/backend/app/api/src/lib/service/singlepage/index.ts:97,129,204` поиск учитывает точный путь, шаблоны и маски. При поиске и сортировке по скрытым полям ограничение на конкретный UUID сохраняет приоритет.
- `libs/shared/backend/api/src/lib/mutation-effects/consistency.ts:77,509,719,760` управляет кэшированием ответа. Проверка без рекурсии и повторные запросы к двум видам маршрутов с настоящими PostgreSQL и Redis находятся в `apps/api/specs/integration/admin-crud.integration.spec.ts:242-308`.

В подключённой тестовой БД у связи Subject с заказом есть POST на коллекцию и шаблон DELETE по ID без роли. В `5e60d1297f` шаблон DELETE блокировался отдельной проверкой. Теперь оба разрешения публичны. При проверке существующие назначения не меняли, реальные связи с заказами не удаляли. Для дочерних проектов необходима проверка собственных разрешений, включая шаблоны записи.

## Почему пропали цены пополнения и обложки

На `fb4ff1e46d` у обоих предложений работал POST `quote`. Гость получал HTTP 200 и пустой список валют. В БД были и формула, и цены. У пяти связей предложения с атрибутами отсутствовал GET. У пополнения это цена и формула, у обложки ещё и версия формулы.

- `libs/modules/ecommerce/relations/stores-to-products/backend/app/api/src/lib/controller/singlepage/quote/index.ts:58-64` выполняет расчёт с правами читателя. В `service/singlepage/catalog.ts:109-141` того же пакета сервис по связям находит значения, ключи и валюты. Без связи он не получает цену.
- `libs/modules/ecommerce/models/store/frontend/component/src/lib/singlepage/product-price-default/client.tsx:38-41,59-64` выбирает доступную валюту из ответа. Пустой список оставлял обе карточки без цены.
- `apps/api/specs/scenario/singlepagestartup/youtube-cover/test-utils/finance.ts:144-159` и `funnel.ts:182-193` теперь выдают точные GET на созданные связи. Для уже созданных записей те же права добавлены через SDK Permission. Штатный экспорт исключает пути с локальными UUID.

## Маршруты с собственной аутентификацией

На `f1d1595dd1` массив `controllerGuardedRoutes` в `libs/modules/rbac/models/permission/backend/app/api/src/lib/service/singlepage/sensitive-routes.ts:33-140` исключал из RBAC целые группы операций. Удаление Permission не закрывало маршрут. Другие списки в том же файле ограничивали кэш или подсказки в админке. Упоминание там финансовой операции само по себе не давало права её вызывать. В `apps/api/app.ts:123-137` выдача файлов и регистрация маршрутов Consistency предшествовали проверке доступа.

После исправления `apps/api/app.ts:123-144` подключает авторизацию до этих обработчиков. В `libs/middlewares/src/lib/is-authorized/routes/singlepage.ts:14-53` остались операции аутентификации, favicon и GET страницы SEO. Остальные прикладные запросы передаются в Subject через `libs/middlewares/src/lib/is-authorized/index.ts:52-79`. Предварительный запрос CORS не вызывает прикладной обработчик. Для доверенного серверного ключа сохранена проверка в `libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/authentication/is-authorized/index.ts:22-36`.

Сверка с 2 542 маршрутами Hono дала 68 недостающих пар метода и пути. В их числе отдельные GET и HEAD для файлов и три вида справочников магазина. В API нет прежних GET содержимого статьи по пути с окончанием `/articles/:articleId/content` и POST на `/orders/:orderId/work`. Выдавать права на эти пути не потребовалось. В `libs/modules/rbac/models/permission/backend/app/api/src/lib/service/singlepage/index.ts:63-111,221-245` точный путь имеет приоритет над шаблоном, включая конечный параметр `[...name]`. В `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/permission-defaults/index.ts:55-103` подсказки зависят от выгрузки и действующих связей с ролями и оплатой.

## Кто владеет выбором записей и настройками по умолчанию

В `009672abbc` у 17 моделей и семи связей появились по три файла в `startup/admin-v2/select-input`. В Wallet развилка между клиентом и сервером попала в `libs/modules/billing/models/wallet/frontend/component/src/lib/startup/admin-v2/select-input/index.tsx:5` (состояние `764a961a72`). Этот путь позволял 46 формам получить клиентский компонент без серверных импортов. Он одновременно занимал ключ, которым проект переопределяет вариант. Удаление проектной папки ломало импорты самих форм.

В `eae4c46c00` прямой импорт из Startup заменили дополнительным файлом в корне компонента. Он повторял выбор варианта вручную. Генератор создавал такой файл у 67 моделей и 100 связей. Только 71 из 167 файлов использовался формами. После ревью Currency владелец подтвердил единый контракт импорта для всех вариантов.

Форма `libs/modules/billing/relations/wallets-to-currencies/frontend/component/src/lib/singlepage/admin-v2/form/index.tsx:14` импортирует обычный компонент Currency и передаёт `variant="admin-v2-select-input"` на строке 48. Реестр `libs/modules/billing/models/currency/frontend/component/src/lib/variants.ts:4` сначала подключает Singlepage, затем Startup. Компонент `src/lib/index.tsx:5` выбирает запись по ключу. Клиентская ветка `src/lib/singlepage/admin-v2/select-input/index.tsx:12` вызывает локальный компонент с клиентским SDK. Тот же путь используют семь форм для Currency.

У всех 213 пакетов моделей и связей в корне компонента остались `index.ts` и `src/`. У всех 146 форм проверены публичные импорты и выбор через `variant`. В Host 11 типов внешних виджетов выбираются из таблицы по имени модуля и получают тот же ключ. У вспомогательного файла RBAC чтение `variants.default` при загрузке модуля создавало цикл. Вызов публичного компонента откладывает выбор до рендера.

Проверка сохранения выявила отдельную ошибку. В `libs/shared/frontend/components/src/lib/singlepage/admin-v2/form/schema.tsx:131` форма отправляет в PATCH только изменённые поля. Выбор из результатов поиска не помечал поле изменённым. При смене роли и кошелька уходила одна роль. В `libs/shared/ui/adapter/src/lib/input/select-with-search/Component.tsx:70` включён `shouldDirty`. В Chromium проверены тело запроса и выбранный ID после повторного открытия формы.

Другие места, где на стороне проекта оказались штатные операции, проверены отдельно.

| Область | Где теперь находится реализация |
|---|---|
| Методы Wallet, Execution и SubjectsToIdentities | Публичный SDK экспортирует единый `api`. Проект меняет нужный метод в Startup. Отдельные имена промежуточной версии удалены. |
| Команды Telegram | `libs/modules/agent/models/agent/backend/app/api/src/lib/service/singlepage/index.ts:192` и `:297`. Сервис объединяет список один раз, проект возвращает свои определения. |
| Доставка | `libs/modules/ecommerce/relations/stores-to-products/backend/app/api/src/lib/service/singlepage/quote/routing.ts:269`. Startup передаёт класс адаптера в фабрику. |
| LLM | `apps/llm/singlepage/catalog.py:76` и `apps/llm/singlepage/service.py:170`. В `apps/llm/services/gateway.py:8` подключается проектный каталог. |
| Общие компоненты | `libs/shared/ui/adapter/src/lib/wrappers/error-boundary/error/index.tsx:9` и `libs/shared/utils/src/lib/telegram-bot-service-messages/index.ts:4` объединяют реестры. В Startup оба реестра пусты. |
| Studio | `apps/studio/modules/website-builder/widget/singlepage/content-default/Component.stories.tsx:48`. Пример с другим текстом доступен в Storybook без автоматической замены базового Widget. |

Бизнес-модуль `libs/modules/startup`, запуск процесса Telegram и материалы проекта в Studio имеют другое назначение. Их нельзя считать реализацией слоя Startup по совпадению имени. В `package.json:83` зарегистрирована проверка поставки `check:framework-startup`. Её запускают до добавления клиентских настроек. Сценарий в `tools/plugins/sps-generator-plugin/src/generators/frontend-component-variant/generator.spec.ts:233` отдельно воспроизводит повторную генерацию с клиентскими изменениями.

## Чтение по ID и выбор варианта после ревью Wallet

На ревизии `1c74359e65` у 49 из 213 компонентов приведение к `ComponentType<IComponentProps>` скрывало от TypeScript потерю связи между ключом и типом пропсов. На выполнение приведение не влияет. При неизвестном ключе React получал неопределённый тип компонента. Эталон `libs/modules/billing/models/currency/frontend/component/src/lib/index.tsx:5` проверяет результат поиска. Такое поведение теперь охватывает все модели и связи в `tools/plugins/sps-generator-plugin/src/generators/frontend-component-variant/hidden.spec.ts:31`.

В 167 списках выбора у двух веток общий дочерний компонент. Например, `libs/modules/billing/models/wallet/frontend/component/src/lib/singlepage/admin-v2/select-input/index.tsx:11` выбирает способ чтения, а `client.tsx:9` передаёт отображение клиентскому компоненту с SDK браузера. Каждый вызов проходит по одной ветке.

## Единая запись в SDK, CRUD и populate

В `1b59d399c6` у 205 из 213 сущностей SDK Model уже экспортировал `ISelectSchema` как `IModel`. Остальные восемь определяли тип отдельно. Это были CRM Task, Funnel и TasksToStages, две связи Ecommerce с позицией заказа и платёжным намерением, Billing PaymentIntent, RBAC Identity и SubjectsToBillingModuleTransactions. Причины различались. У Identity и PaymentIntent публичные ответы исключали служебные поля. У остальных к полям записи добавлялись данные из других таблиц или вычисляемые значения. Transaction входил в первые 205, но базовые классы сервера использовали тип квитанции. Сравнение только двух экспортов SDK не выявило бы подмену.

| Что проверять | Реализация после исправления |
| --- | --- |
| Запись и вызовы CRUD | `libs/modules/billing/models/transaction/sdk/model/src/lib/index.ts:60` и `backend/app/api/src/lib/app.ts:8`, `controller/singlepage/index.ts:15`, `service/singlepage/index.ts:72` в той же модели. У всех базовых классов один тип записи. |
| Полные связанные записи | `libs/modules/billing/models/transaction/sdk/model/src/lib/index.ts:63` и `libs/modules/billing/models/wallet/sdk/model/src/lib/index.ts:35`. Корневая запись сохраняет все поля. Соседняя транзакция остаётся полной строкой. Обход завершается на связях с ID кошельков. |
| Расчёт | `libs/modules/billing/models/transaction/backend/app/api/src/lib/service/singlepage/index.ts:99` собирает квитанцию. `libs/modules/billing/models/wallet/backend/app/api/src/lib/service/singlepage/index.ts:52` вычисляет остатки и движения для выбранного кошелька. Сумма комиссии участника может отличаться от суммы всей операции. |
| Права и назначение полей | `apps/api/specs/integration/admin-crud.integration.spec.ts:142` сравнивает обычный ответ с базовыми полями графа и проверяет отдельные права. `libs/modules/billing/models/transaction/backend/app/api/src/lib/service/singlepage/wallet-posting.integration.spec.ts:639` проверяет комиссию и исходные записи. |
| Выбор предложения и привязка товара | `libs/modules/ecommerce/relations/orders-to-products/backend/app/api/src/lib/service/singlepage/index.ts:81`. Сервис подставляет предложение и родителя только в операции выбора. Источник этих ID — отдельные связи. |
| Дополнительные поля участников | `libs/modules/rbac/relations/subjects-to-billing-module-transactions/backend/app/api/src/lib/service/singlepage/index.ts:35`, `libs/modules/rbac/relations/subjects-to-ecommerce-module-stores/backend/app/api/src/lib/service/singlepage/index.ts:78` и `libs/modules/social/relations/profiles-to-knowledge-module-sources/backend/app/api/src/lib/service/singlepage/index.ts:30`. Потребители запрашивают расчёт явно. |
| Повторная генерация | `tools/plugins/sps-generator-plugin/src/generators/relation/generator.spec.ts:365` проверяет поля Startup у модели и связи. В том же файле с 445-й строки компилятор сравнивает установленные SDK с их схемами, включая типы и допустимость null. |

## Known Pitfalls (from implementation)

### Конфигурация GitHub Project в checkout

- **Phase**: Research, Plan
- **Occurrences**: 3
- **Symptom**: штатные команды чтения и смены статуса завершались до обращения к доске.
- **Root Cause**: в checkout отсутствовала конфигурация GitHub Project.
- **Fix**: по членству задачи в Project восстановлены четыре параметра маршрутизации. Затем штатный helper подтвердил статус и переходы по доске.
- **Preventive Action**: при повторении ошибки проверить локальные параметры проекта и перечитать статус через helper до смены этапа.
- **References**: [журнал инцидента](../../processes/singlepagestartup/ISSUE-365.md#incident-1--отсутствует-конфигурация-github-project-в-checkout).
