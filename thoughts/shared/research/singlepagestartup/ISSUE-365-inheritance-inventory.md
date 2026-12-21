# #365 — полный инвентарь слоёв Singlepage и Startup

Ревизия `bd72383cf3e85f403afd0e46a671fc36760a5480`. Дополнение к [исследованию #365](ISSUE-365.md).

Пути получены из списка отслеживаемых Git файлов командой `git ls-files libs/modules`. Активные сущности определены по наличию `backend/app/api/src/lib/bootstrap.ts`. Из 217 каталогов сущностей 213 имеют backend API, 4 сохраняют историю миграций прежних relations. Тестовые файлы, fixtures и сгенерированные миграции не являются отдельными классами наследования.

## 1. Активные модели и relations

Идентификатор каждой строки дополняется префиксом `libs/modules/`. Ячейка указывает действительную форму соответствующей части сущности на исследованной ревизии.

| Обозначение | Значение |
| --- | --- |
| L | Есть обе точки Singlepage/Startup в принятой для этой части структуре. |
| F | Исполнение или контракт в плоском файле, оба слоя отсутствуют. |
| I | Плоский каталог с `index.ts`, отдельные слои отсутствуют. |
| P | Частичное разделение (в SDK model только словари/подписи, сам контракт плоский). |
| — | Такой пакет или каталог отсутствует. У Constraints означает отсутствие отдельного registry ограничений, которые могут определяться непосредственно в schema.ts. |

Точные пути для чтения каждой ячейки следующей матрицы.

| Колонка | Путь относительно сущности |
| --- | --- |
| Ctrl | `backend/app/api/src/lib/controller.ts` (F) или `controller/index.ts` (I/L); при L также `controller/{singlepage,startup}/index.ts`. |
| Svc | `backend/app/api/src/lib/service/index.ts`, `service/{singlepage,startup}/index.ts`. |
| Repo | `backend/app/api/src/lib/repository.ts` (F) либо `repository/index.ts` (I). |
| Conf | `backend/app/api/src/lib/configuration.ts`. |
| App | `backend/app/api/src/lib/app.ts`. |
| Boot | `backend/app/api/src/lib/bootstrap.ts`. |
| Fields | `backend/repository/database/src/lib/schema.ts` (F) либо `fields/{index,singlepage,startup}.ts` (L). |
| Constraints | `backend/repository/database/src/lib/constraints/{index,singlepage,startup}.ts`. |
| SDK M | `sdk/model/src/lib/index.ts`; при P имеются парные JSON-словари в `sdk/model/src/lib/{singlepage,startup}/`. |
| SDK C/S | `sdk/{client,server}/index.ts` (F) либо публичный индекс и слои `src/lib/{singlepage,startup}/` (L). |
| UI | `frontend/component/src/lib/{singlepage,startup}/variants.ts`, публичный registry и типы. |
| MD | `frontend/markdown/src/lib/{singlepage,startup}/variants.ts`, публичный `frontend/markdown/index.ts`. |

| Часть | L | F | I | P | — |
| --- | ---: | ---: | ---: | ---: | ---: |
| Controller | 161 | 42 | 10 | 0 | 0 |
| Service | 213 | 0 | 0 | 0 | 0 |
| Repository | 0 | 210 | 3 | 0 | 0 |
| Configuration | 0 | 213 | 0 | 0 | 0 |
| App | 0 | 213 | 0 | 0 | 0 |
| Bootstrap | 0 | 213 | 0 | 0 | 0 |
| Fields | 76 | 137 | 0 | 0 | 0 |
| Constraints | 13 | 0 | 0 | 0 | 200 |
| SDK model | 0 | 211 | 0 | 2 | 0 |
| SDK client | 165 | 48 | 0 | 0 | 0 |
| SDK server | 165 | 31 | 0 | 0 | 17 |
| Component | 185 | 0 | 0 | 0 | 28 |
| Markdown | 213 | 0 | 0 | 0 | 0 |

Все 213 сущностей также имеют плоские `backend/repository/database/src/lib/{index,config,migrate,schema}.ts`. У 76 из них schema использует слоистые Fields, а отдельно у 13 — слоистые Constraints. Остальные схемы перечислены в матрице как F в колонке Fields.

| Сущность | Ctrl | Svc | Repo | Conf | App | Boot | Fields | Constraints | SDK M | SDK C | SDK S | UI | MD |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `agent/models/agent` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `agent/models/widget` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `analytic/models/metric` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `analytic/models/widget` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `billing/models/currency` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `billing/models/invoice` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `billing/models/payment-intent` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `billing/models/transaction` | L | L | F | F | F | F | F | — | F | F | F | L | L |
| `billing/models/wallet` | L | L | F | F | F | F | F | — | F | F | F | L | L |
| `billing/models/widget` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `billing/relations/invoices-to-transactions` | F | L | F | F | F | F | F | — | F | F | F | — | L |
| `billing/relations/payment-intents-to-currencies` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `billing/relations/payment-intents-to-invoices` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `billing/relations/transactions-to-currencies` | F | L | F | F | F | F | F | — | F | F | F | — | L |
| `billing/relations/transactions-to-transactions` | F | L | F | F | F | F | F | — | F | F | F | — | L |
| `billing/relations/transactions-to-wallets` | L | L | F | F | F | F | F | — | F | F | F | — | L |
| `billing/relations/wallets-to-currencies` | L | L | F | F | F | F | F | — | F | F | — | — | L |
| `blog/models/article` | I | L | F | F | F | F | L | — | F | L | L | L | L |
| `blog/models/category` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `blog/models/widget` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `blog/relations/articles-to-ecommerce-module-products` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `blog/relations/articles-to-file-storage-module-files` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `blog/relations/articles-to-website-builder-module-widgets` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `blog/relations/categories-to-articles` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `blog/relations/categories-to-website-builder-module-widgets` | I | L | F | F | F | F | F | — | F | L | L | L | L |
| `blog/relations/widgets-to-articles` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `blog/relations/widgets-to-categories` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `blog/relations/widgets-to-website-builder-module-widgets` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `broadcast/models/channel` | L | L | I | F | F | F | L | — | F | L | L | L | L |
| `broadcast/models/message` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `broadcast/relations/channels-to-messages` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `crm/models/form` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `crm/models/funnel` | F | L | F | F | F | F | L | — | F | F | — | L | L |
| `crm/models/input` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `crm/models/option` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `crm/models/request` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `crm/models/stage` | F | L | F | F | F | F | L | — | F | F | — | L | L |
| `crm/models/step` | I | L | F | F | F | F | L | — | F | L | L | L | L |
| `crm/models/task` | F | L | F | F | F | F | L | — | F | F | — | L | L |
| `crm/models/widget` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `crm/relations/forms-to-requests` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `crm/relations/forms-to-steps` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `crm/relations/funnels-to-stages` | F | L | F | F | F | F | F | — | F | F | — | L | L |
| `crm/relations/funnels-to-tasks` | F | L | F | F | F | F | F | — | F | F | — | L | L |
| `crm/relations/inputs-to-options` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `crm/relations/options-to-file-storage-module-files` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `crm/relations/requests-to-tasks-to-stages` | F | L | F | F | F | F | F | — | F | F | F | L | L |
| `crm/relations/steps-to-inputs` | I | L | F | F | F | F | F | — | F | L | L | L | L |
| `crm/relations/tasks-to-stages` | F | L | F | F | F | F | L | — | F | F | — | L | L |
| `crm/relations/tasks-to-tasks` | F | L | F | F | F | F | F | — | F | F | F | L | L |
| `crm/relations/widgets-to-forms` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `crm/relations/widgets-to-website-builder-module-widgets` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/models/attribute` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `ecommerce/models/attribute-key` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `ecommerce/models/category` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `ecommerce/models/order` | L | L | F | F | F | F | L | — | P | L | L | L | L |
| `ecommerce/models/product` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `ecommerce/models/store` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `ecommerce/models/widget` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `ecommerce/relations/attribute-keys-to-attributes` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/relations/attributes-to-billing-module-currencies` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/relations/categories-to-file-storage-module-files` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/relations/categories-to-products` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/relations/categories-to-website-builder-module-widgets` | I | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/relations/orders-to-billing-module-currencies` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/relations/orders-to-billing-module-payment-intents` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/relations/orders-to-billing-module-payment-intents-to-billing-module-wallets` | F | L | F | F | F | F | F | — | F | F | — | — | L |
| `ecommerce/relations/orders-to-billing-module-payment-intents-to-orders-to-products` | F | L | F | F | F | F | F | — | F | F | F | — | L |
| `ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-billing-module-wallets` | F | L | F | F | F | F | F | — | F | F | F | — | L |
| `ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-products` | F | L | F | F | F | F | F | — | F | F | F | — | L |
| `ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-products-to-attributes` | F | L | F | F | F | F | F | — | F | F | F | — | L |
| `ecommerce/relations/orders-to-billing-module-transactions` | L | L | F | F | F | F | F | — | F | L | L | — | L |
| `ecommerce/relations/orders-to-crm-module-tasks` | F | L | F | F | F | F | F | — | F | F | — | L | L |
| `ecommerce/relations/orders-to-crm-module-tasks-to-stages` | F | L | F | F | F | F | F | — | F | F | F | L | L |
| `ecommerce/relations/orders-to-file-storage-module-files` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/relations/orders-to-file-storage-module-files-to-crm-module-tasks-to-stages` | F | L | F | F | F | F | F | — | F | F | F | L | L |
| `ecommerce/relations/orders-to-products` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/relations/orders-to-products-to-billing-module-transactions` | F | L | F | F | F | F | F | — | F | F | F | — | L |
| `ecommerce/relations/orders-to-products-to-orders-to-products` | F | L | F | F | F | F | F | — | F | F | F | — | L |
| `ecommerce/relations/orders-to-products-to-stores-to-products` | F | L | F | F | F | F | F | — | F | F | F | — | L |
| `ecommerce/relations/products-to-attributes` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/relations/products-to-file-storage-module-files` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/relations/products-to-website-builder-module-widgets` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/relations/stores-to-attributes` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/relations/stores-to-billing-module-wallets` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-currencies` | F | L | F | F | F | F | F | — | F | F | F | — | L |
| `ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-transactions` | F | L | F | F | F | F | F | — | F | F | F | — | L |
| `ecommerce/relations/stores-to-crm-module-funnels` | F | L | F | F | F | F | F | — | F | F | — | L | L |
| `ecommerce/relations/stores-to-orders` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/relations/stores-to-products` | L | L | F | F | F | F | F | — | P | L | L | L | L |
| `ecommerce/relations/stores-to-products-to-attributes` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/relations/stores-to-products-to-crm-module-funnels` | F | L | F | F | F | F | F | — | F | F | — | L | L |
| `ecommerce/relations/stores-to-products-to-crm-module-tasks` | F | L | F | F | F | F | F | — | F | F | — | L | L |
| `ecommerce/relations/stores-to-products-to-crm-module-tasks-to-stages` | F | L | F | F | F | F | F | — | F | F | F | L | L |
| `ecommerce/relations/stores-to-products-to-stores-to-products` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/relations/widgets-to-categories` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/relations/widgets-to-products` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `ecommerce/relations/widgets-to-stores` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `file-storage/models/file` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `file-storage/models/widget` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `file-storage/relations/widgets-to-files` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `host/models/layout` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `host/models/metadata` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `host/models/page` | L | L | I | F | F | F | L | — | F | L | L | L | L |
| `host/models/widget` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `host/relations/layouts-to-widgets` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `host/relations/metadata-to-file-storage-module-files` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `host/relations/pages-to-file-storage-module-files` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `host/relations/pages-to-layouts` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `host/relations/pages-to-metadata` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `host/relations/pages-to-widgets` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `host/relations/widgets-to-external-widgets` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `knowledge/models/chunk` | I | L | F | F | F | F | L | — | F | L | L | L | L |
| `knowledge/models/source` | I | L | F | F | F | F | L | — | F | L | L | L | L |
| `knowledge/relations/sources-to-chunks` | I | L | F | F | F | F | F | — | F | L | L | L | L |
| `knowledge/relations/sources-to-file-storage-module-files` | I | L | F | F | F | F | F | — | F | L | L | L | L |
| `notification/models/notification` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `notification/models/template` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `notification/models/topic` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `notification/models/widget` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `notification/relations/notifications-to-templates` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `notification/relations/topics-to-notifications` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `rbac/models/action` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `rbac/models/execution` | I | L | F | F | F | F | L | — | F | F | F | L | L |
| `rbac/models/identity` | L | L | F | F | F | F | L | L | F | L | L | L | L |
| `rbac/models/permission` | L | L | F | F | F | F | L | L | F | L | L | L | L |
| `rbac/models/role` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `rbac/models/subject` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `rbac/models/widget` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `rbac/relations/executions-to-billing-module-transactions` | F | L | F | F | F | F | F | — | F | F | F | L | L |
| `rbac/relations/executions-to-crm-module-tasks-to-stages` | F | L | F | F | F | F | F | — | F | F | F | L | L |
| `rbac/relations/executions-to-social-module-messages` | F | L | F | F | F | F | F | — | F | F | F | — | L |
| `rbac/relations/permissions-to-billing-module-currencies` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `rbac/relations/roles-to-ecommerce-module-products` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `rbac/relations/roles-to-permissions` | L | L | F | F | F | F | L | L | F | L | L | L | L |
| `rbac/relations/subjects-to-actions` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `rbac/relations/subjects-to-billing-module-payment-intents` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `rbac/relations/subjects-to-billing-module-transactions` | F | L | F | F | F | F | F | — | F | F | — | — | L |
| `rbac/relations/subjects-to-billing-module-wallets` | L | L | F | F | F | F | F | — | F | F | F | L | L |
| `rbac/relations/subjects-to-blog-module-articles` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `rbac/relations/subjects-to-crm-module-tasks` | F | L | F | F | F | F | F | — | F | F | — | — | L |
| `rbac/relations/subjects-to-ecommerce-module-orders` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `rbac/relations/subjects-to-ecommerce-module-products` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `rbac/relations/subjects-to-ecommerce-module-stores` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `rbac/relations/subjects-to-ecommerce-module-stores-to-subjects` | F | L | F | F | F | F | F | — | F | F | F | — | L |
| `rbac/relations/subjects-to-executions` | F | L | F | F | F | F | F | — | F | F | F | L | L |
| `rbac/relations/subjects-to-file-storage-module-files` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `rbac/relations/subjects-to-identities` | L | L | F | F | F | F | L | L | F | L | L | L | L |
| `rbac/relations/subjects-to-notification-module-topics` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `rbac/relations/subjects-to-roles` | L | L | F | F | F | F | L | L | F | L | L | L | L |
| `rbac/relations/subjects-to-social-module-chats` | F | L | F | F | F | F | F | — | F | F | — | — | L |
| `rbac/relations/subjects-to-social-module-profiles` | L | L | F | F | F | F | L | L | F | L | L | L | L |
| `rbac/relations/widgets-to-crm-module-widgets` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `rbac/relations/widgets-to-ecommerce-module-widgets` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `rbac/relations/widgets-to-website-builder-module-widgets` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `social/models/action` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `social/models/attribute` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `social/models/attribute-key` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `social/models/chat` | L | L | F | F | F | F | L | L | F | L | L | L | L |
| `social/models/message` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `social/models/profile` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `social/models/skill` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `social/models/thread` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `social/models/widget` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `social/relations/actions-to-crm-module-tasks-to-stages` | F | L | F | F | F | F | F | — | F | F | F | — | L |
| `social/relations/attribute-keys-to-attributes` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `social/relations/chats-to-actions` | L | L | F | F | F | F | L | L | F | L | L | L | L |
| `social/relations/chats-to-crm-module-tasks` | F | L | F | F | F | F | F | — | F | F | — | — | L |
| `social/relations/chats-to-ecommerce-module-orders` | F | L | F | F | F | F | F | — | F | F | — | — | L |
| `social/relations/chats-to-file-storage-module-files` | L | L | F | F | F | F | F | — | F | L | L | — | L |
| `social/relations/chats-to-messages` | L | L | F | F | F | F | L | L | F | L | L | L | L |
| `social/relations/chats-to-threads` | L | L | F | F | F | F | L | L | F | L | L | L | L |
| `social/relations/messages-to-file-storage-module-files` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `social/relations/messages-to-knowledge-module-sources` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `social/relations/profiles-to-actions` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `social/relations/profiles-to-attributes` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `social/relations/profiles-to-blog-module-articles` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `social/relations/profiles-to-chats` | L | L | F | F | F | F | L | L | F | L | L | L | L |
| `social/relations/profiles-to-ecommerce-module-products` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `social/relations/profiles-to-file-storage-module-files` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `social/relations/profiles-to-knowledge-module-sources` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `social/relations/profiles-to-knowledge-module-sources-to-ecommerce-module-stores` | F | L | F | F | F | F | F | — | F | F | F | — | L |
| `social/relations/profiles-to-knowledge-module-sources-to-ecommerce-module-stores-to-products` | F | L | F | F | F | F | F | — | F | F | F | — | L |
| `social/relations/profiles-to-knowledge-module-sources-to-threads` | F | L | F | F | F | F | F | — | F | F | F | — | L |
| `social/relations/profiles-to-messages` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `social/relations/profiles-to-skills` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `social/relations/profiles-to-website-builder-module-widgets` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `social/relations/skills-to-knowledge-module-sources` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `social/relations/threads-to-actions` | L | L | F | F | F | F | L | L | F | L | L | L | L |
| `social/relations/threads-to-ecommerce-module-products` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `social/relations/threads-to-messages` | L | L | F | F | F | F | L | L | F | L | L | L | L |
| `social/relations/widgets-to-website-builder-module-widgets` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `startup/models/widget` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `website-builder/models/button` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `website-builder/models/buttons-array` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `website-builder/models/feature` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `website-builder/models/logotype` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `website-builder/models/slide` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `website-builder/models/slider` | L | L | F | F | F | F | L | — | F | L | L | L | L |
| `website-builder/models/widget` | L | L | I | F | F | F | L | — | F | L | L | L | L |
| `website-builder/relations/buttons-arrays-to-buttons` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `website-builder/relations/buttons-to-file-storage-module-files` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `website-builder/relations/features-to-buttons-arrays` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `website-builder/relations/features-to-file-storage-module-files` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `website-builder/relations/logotypes-to-file-storage-module-files` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `website-builder/relations/sliders-to-slides` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `website-builder/relations/slides-to-buttons-arrays` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `website-builder/relations/slides-to-file-storage-module-files` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `website-builder/relations/widgets-to-buttons-arrays` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `website-builder/relations/widgets-to-features` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `website-builder/relations/widgets-to-file-storage-module-files` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `website-builder/relations/widgets-to-logotypes` | L | L | F | F | F | F | F | — | F | L | L | L | L |
| `website-builder/relations/widgets-to-sliders` | L | L | F | F | F | F | F | — | F | L | L | L | L |

### История четырёх удалённых relations

У следующих каталогов нет активного bootstrap. Они сохраняются для миграций, поэтому отсутствие современных пакетов отмечается отдельно.

| Каталог от `libs/modules/` | Состояние |
| --- | --- |
| `rbac/relations/subjects-to-identities-to-ecommerce-module-stores` | 5 файлов истории миграций, дополнительно `backend/repository/database/src/lib/config.ts`, `backend/repository/database/src/lib/migrate.ts`, `backend/repository/database/src/lib/schema.ts`. |
| `rbac/relations/subjects-to-provider-agents` | 5 файлов истории миграций. |
| `rbac/relations/subjects-to-provider-identities` | 3 файлов истории миграций. |
| `rbac/relations/subjects-to-wallet-operations` | 11 файлов истории миграций. |

## 2. Вложенные backend-операции без самостоятельной точки Startup

Классы и файлы внутри слоистого Controller/Service также проверены. Отсутствие отдельного Startup-файла у внутреннего helper не отменяет наследование целого Controller/Service, однако самостоятельная операция, которую вызывают через прямой Singlepage import, собственной точки расширения не имеет. Поэтому статистика ниже имеет другую область, чем подсчёт 52 контроллеров.

Метод: файлы `.ts` в `backend/app/api/src/lib/{controller,service}/{singlepage,startup}/` активных сущностей; корневой `index.ts` роли исключён, как и файлы с суффиксами `.spec.`, `.test.`, `.fixture.`. Совпадение сравнивается по смысловому относительному пути, например `foo.ts` и `foo/index.ts`. Колонка «класс» фиксирует файл с синтаксической конструкцией `export class` или `export abstract class`; прочие строки могут содержать функции, интерфейсы, реэкспорты и вспомогательную логику.

| Роль | Singlepage, файлов | Startup, файлов | Путь совпал | Нет пары | Из них файл с классом |
| --- | ---: | ---: | ---: | ---: | ---: |
| controller | 186 | 1 | 1 | 185 | 179 |
| service | 237 | 132 | 132 | 105 | 81 |

### controller — файлы Singlepage без соответствующего Startup (185)

Для каждой сущности ниже пути указаны относительно `libs/modules/<сущность>/backend/app/api/src/lib/controller/singlepage/`. Номера строк у классов указывают на их объявления.

#### `agent/models/agent`

- `billing-module/invoice/delete-failed.ts` (`Handler` L8)
- `billing-module/payment-intent/check.ts` (`Handler` L8)
- `billing-module/payment-intent/delete-failed.ts` (`Handler` L8)
- `broadcast-module/message/delete-expied.ts` (`Handler` L7)
- `cron.ts` (`Handler` L6)
- `dummy.ts` (`Handler` L6)
- `ecommerce-module/order/check.ts` (`Handler` L17)
- `ecommerce-module/order/delete-canceled.ts` (`Handler` L7)
- `notification-module/topics/send-all.ts` (`Handler` L8)
- `page/cache.ts` (`Handler` L25)
- `page/indexnow.ts` (`Handler` L6)
- `rbac-module/execution/check.ts` (`Handler` L6)
- `rbac-module/subject/check.ts` (`Handler` L11)
- `rbac-module/subject/delete-anonymous.ts` (`Handler` L8)
- `telegram/bot.ts` (`Handler` L15)
- `telegram/commands.ts` (`Handler` L6)

#### `broadcast/models/channel`

- `delivery.ts` (`Handler` L7)
- `message/create/index.ts` (`Handler` L6)
- `message/delete/index.ts` (`Handler` L6)
- `message/find/index.ts` (`Handler` L10)
- `push-message/index.ts` (`Handler` L6)

#### `broadcast/relations/channels-to-messages`

- `message/index.ts` (`Handler` L7)

#### `ecommerce/models/attribute`

- `billing-module-currency/find/index.ts` (`Handler` L16)

#### `ecommerce/models/order`

- `clear-old-orders/index.ts` (`Handler` L6)
- `find-by-id/checkout-attributes/index.ts` (`Handler` L7)
- `find-by-id/extended/index.ts` (`Handler` L7)
- `find-by-id/orders-to-products/update/index.ts` (`Handler` L8)
- `find-by-id/quantity/index.ts` (`Handler` L8)
- `find-by-id/total/index.ts` (`Handler` L8)
- `update/index.ts` (`Handler` L8)

#### `ecommerce/models/product`

- `extended/index.ts` (`Handler` L7)

#### `ecommerce/relations/orders-to-products`

- `total/index.ts` (`Handler` L7)

#### `ecommerce/relations/stores-to-products`

- `address-suggestions/index.ts` (`Handler` L15)
- `quote/index.ts` (`Handler` L45)

#### `file-storage/models/file`

- `content/index.ts` (`Handler` L7)
- `create-from-url/index.ts` (`Handler` L15)
- `create-private/index.ts` (`Handler` L6)
- `create/index.ts` (`Handler` L6)
- `delete/index.ts` (`Handler` L6)
- `generate/index.ts` (`Handler` L8)
- `metadata/index.ts` (`Handler` L11)
- `public-asset/index.ts` (`Handler` L5)
- `update/index.ts` (`Handler` L6)

#### `host/models/page`

- `content/index.ts` (`Handler` L9)
- `find-by-url/index.ts` (`Handler` L8)
- `indexing/index.ts` (`Handler` L7)
- `preview/index.ts` (`Handler` L14)
- `seo/index.ts` (`Handler` L7)
- `url-segment-value/index.ts` (`Handler` L8)
- `urls/index.ts` (`Handler` L6)

#### `notification/models/notification`

- `delete.ts` (`Handler` L6)
- `send/index.ts` (`Handler` L6)
- `update.ts` (`Handler` L6)

#### `notification/models/template`

- `render/index.ts` (`Handler` L9)

#### `notification/models/topic`

- `send-all/index.ts` (`Handler` L6)

#### `rbac/models/action`

- `consume.ts` (`Handler` L6)

#### `rbac/models/identity`

- `change-password/index.ts` (`Handler` L7)
- `email-and-password/index.ts` (`Handler` L7)

#### `rbac/models/permission`

- `find-by-route/index.ts` (`Handler` L7)
- `resolve-by-route/index.ts` (`Handler` L7)

#### `rbac/models/role`

- `public-resource-ids/index.ts` (`Handler` L6)

#### `rbac/models/subject`

- `authentication/email-and-password/authentication/index.ts` (`Handler` L7)
- `authentication/email-and-password/forgot-password.ts` (`Handler` L17)
- `authentication/email-and-password/registration/index.ts` (`Handler` L89)
- `authentication/email-and-password/reset-password.ts` (`Handler` L6)
- `authentication/ethereum-virtual-machine/index.ts` (`Handler` L7)
- `authentication/ethereum-virtual-machine/nonce.ts` (`Handler` L6)
- `authentication/init.ts` (`Handler` L7)
- `authentication/is-authorized/index.ts` (`Handler` L12)
- `authentication/logout.ts` (`Handler` L9)
- `authentication/me.ts` (`Handler` L6)
- `authentication/oauth/callback.ts` (`Handler` L8)
- `authentication/oauth/cookie.ts`
- `authentication/oauth/exchange.ts` (`Handler` L10)
- `authentication/oauth/start.ts` (`Handler` L6)
- `authentication/refresh.ts` (`Handler` L7)
- `authentication/session.ts`
- `billing-module/accounts.ts` (`Handler` L12)
- `billing-module/balance.ts` (`Handler` L7)
- `blog/article/create.ts` (`Handler` L7)
- `blog/article/private-files.ts` (`Handler` L22)
- `blog/article/publications.ts` (`Handler` L29)
- `check.ts` (`Handler` L7)
- `crm-module/from/request/create.ts` (`Handler` L7)
- `crm-module/workspace/index.ts` (`Handler` L46)
- `delete-anonymous.ts` (`Handler` L7)
- `ecommerce-module/catalog/directories.ts` (`Handler` L14)
- `ecommerce-module/catalog/index.ts` (`Handler` L12)
- `ecommerce-module/customer-work/index.ts` (`Handler` L18)
- `ecommerce-module/order/checkout.ts` (`Handler` L8)
- `ecommerce-module/order/create.ts` (`Handler` L12)
- `ecommerce-module/order/freeze-subscription-period/index.ts` (`Handler` L5)
- `ecommerce-module/order/id/delete.ts` (`Handler` L7)
- `ecommerce-module/order/id/quantity.ts` (`Handler` L7)
- `ecommerce-module/order/id/repeat.ts` (`Handler` L6)
- `ecommerce-module/order/id/selection.ts` (`Handler` L8)
- `ecommerce-module/order/id/support.ts` (`Handler` L8)
- `ecommerce-module/order/id/total.ts` (`Handler` L11)
- `ecommerce-module/order/id/update.ts` (`Handler` L12)
- `ecommerce-module/order/id/work/index.ts` (`Handler` L11)
- `ecommerce-module/order/list.ts` (`Handler` L18)
- `ecommerce-module/order/payment-intent/check/index.ts` (`Handler` L6)
- `ecommerce-module/order/payment-intent/provider-webhook/index.ts` (`Handler` L12)
- `ecommerce-module/order/payment-intent/provider/index.ts` (`Handler` L6)
- `ecommerce-module/order/quantity.ts` (`Handler` L8)
- `ecommerce-module/order/total.ts` (`Handler` L12)
- `ecommerce-module/orders-to-products/list.ts` (`Handler` L7)
- `ecommerce-module/product/enforce.ts` (`Handler` L10)
- `ecommerce-module/product/id/checkout.ts` (`Handler` L11)
- `ecommerce-module/product/store-management.ts` (`Handler` L13)
- `ecommerce-module/publication-products.ts` (`Handler` L11)
- `findById/check.ts` (`Handler` L7)
- `identity/change-email.ts` (`Handler` L9)
- `identity/create.ts` (`Handler` L6)
- `identity/delete.ts` (`Handler` L9)
- `identity/find.ts` (`Handler` L8)
- `identity/update.ts` (`Handler` L7)
- `notify.ts` (`Handler` L7)
- `permission-defaults.ts` (`Handler` L4)
- `protected-file.ts` (`Handler` L7)
- `provider-connections/index.ts` (`Handler` L8)
- `revalidate-host-cache.ts` (`Handler` L5)
- `social-module/chat/create.ts` (`Handler` L7)
- `social-module/chat/find-by-id/agent-subject/search.ts` (`Handler` L6)
- `social-module/chat/find-by-id/profile/create.ts` (`Handler` L8)
- `social-module/chat/find-by-id/profile/delete.ts` (`Handler` L8)
- `social-module/chat/find-by-id/profile/search.ts` (`Handler` L9)
- `social-module/chat/find-by-id/thread/create.ts` (`Handler` L20)
- `social-module/chat/find-by-id/thread/delete.ts` (`Handler` L14)
- `social-module/chat/find-by-id/thread/find.ts` (`Handler` L12)
- `social-module/chat/find-by-id/thread/mark-read.ts` (`Handler` L15)
- `social-module/chat/find-by-id/thread/presence.ts` (`Handler` L7)
- `social-module/chat/find-by-id/thread/typing.ts` (`Handler` L10)
- `social-module/chat/find-by-id/thread/update.ts` (`Handler` L13)
- `social-module/chat/find-by-id/update.ts` (`Handler` L7)
- `social-module/profile/find-by-id/avatar/find.ts` (`Handler` L5)
- `social-module/profile/find-by-id/avatar/update.ts` (`Handler` L6)
- `social-module/profile/find-by-id/chat/create.ts` (`Handler` L7)
- `social-module/profile/find-by-id/chat/find-by-id/action/create.ts` (`Handler` L17)
- `social-module/profile/find-by-id/chat/find-by-id/action/find.ts` (`Handler` L9)
- `social-module/profile/find-by-id/chat/find-by-id/cover.ts` (`Handler` L5)
- `social-module/profile/find-by-id/chat/find-by-id/delete.ts` (`Handler` L11)
- `social-module/profile/find-by-id/chat/find-by-id/index.ts` (`Handler` L10)
- `social-module/profile/find-by-id/chat/find-by-id/message/audio-transcription.ts`
- `social-module/profile/find-by-id/chat/find-by-id/message/create.ts` (`Handler` L46)
- `social-module/profile/find-by-id/chat/find-by-id/message/delete.ts` (`Handler` L10)
- `social-module/profile/find-by-id/chat/find-by-id/message/find.ts` (`Handler` L16)
- `social-module/profile/find-by-id/chat/find-by-id/message/update.ts` (`Handler` L19)
- `social-module/profile/find-by-id/chat/find-by-id/openrouter/model-favorites.ts` (`Handler` L26)
- `social-module/profile/find-by-id/chat/find-by-id/openrouter/models.ts` (`Handler` L7)
- `social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/avatar/update.ts` (`Handler` L7)
- `social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/create.ts` (`Handler` L9)
- `social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/find-by-id/delete.ts` (`Handler` L7)
- `social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/find-by-id/files/index.ts` (`Handler` L17)
- `social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/find-by-id/reindex.ts` (`Handler` L7)
- `social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/find-by-id/update.ts` (`Handler` L8)
- `social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/find.ts` (`Handler` L9)
- `social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/helpers.ts`
- `social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/skill/available.ts` (`Handler` L11)
- `social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/skill/create.ts` (`Handler` L17)
- `social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/skill/find.ts` (`Handler` L10)
- `social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/skill/helpers.ts`
- `social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/skill/link.ts` (`Handler` L10)
- `social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/skill/unlink.ts` (`Handler` L7)
- `social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/skill/update.ts` (`Handler` L16)
- `social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/update.ts` (`Handler` L18)
- `social-module/profile/find-by-id/chat/find-by-id/profile/find.ts` (`Handler` L7)
- `social-module/profile/find-by-id/chat/find-by-id/thread/find-by-id/skill/find-by-id/run.ts` (`Handler` L25)
- `social-module/profile/find-by-id/chat/find.ts` (`Handler` L8)
- `social-module/profile/find-by-id/knowledge/source/create.ts` (`Handler` L9)
- `social-module/profile/find-by-id/knowledge/source/find-by-id/delete.ts` (`Handler` L8)
- `social-module/profile/find-by-id/knowledge/source/find-by-id/reindex.ts` (`Handler` L8)
- `social-module/profile/find-by-id/knowledge/source/find-by-id/update.ts` (`Handler` L8)
- `social-module/profile/find-by-id/knowledge/source/find.ts` (`Handler` L13)
- `social-module/profile/find-by-id/knowledge/source/helpers.ts`
- `social-module/profile/find-by-id/knowledge/source/personal.ts` (`Handler` L14)
- `social-module/profile/find-by-id/mcp/server/find.ts` (`Handler` L6)
- `social-module/profile/find-by-id/update.ts` (`Handler` L6)
- `social-module/profile/find.ts` (`Handler` L8)
- `telegram/bootstrap.ts` (`Handler` L6)
- `telegram/storefront.ts` (`Handler` L35)
- `telegram/sync-membership.ts` (`Handler` L6)

#### `social/models/chat`

- `message/find/index.ts` (`Handler` L16)

#### `social/models/profile`

- `authors/index.ts` (`Handler` L10)
- `chat/find/index.ts` (`Handler` L15)


### service — файлы Singlepage без соответствующего Startup (105)

Для каждой сущности ниже пути указаны относительно `libs/modules/<сущность>/backend/app/api/src/lib/service/singlepage/`. Номера строк у классов указывают на их объявления.

#### `agent/models/agent`

- `telegram-message.ts` (`TelegramMessage` L57)
- `telegram-required-subscription-channel/index.ts`

#### `billing/models/payment-intent`

- `provider-checkout.ts` (`ProviderCheckoutRejected` L5, `ProviderCheckout` L26)

#### `billing/models/transaction`

- `provider-payments.ts` (`ProviderPayments` L38)
- `wallet-invoices.ts` (`WalletInvoices` L18)
- `wallet-posting.ts` (`WalletPosting` L68)
- `wallet-receipt.ts` (`WalletReceipt` L24)

#### `crm/models/funnel`

- `utils.ts`

#### `crm/models/task`

- `utils.ts`

#### `ecommerce/models/order`

- `payment-effects.ts` (`OrderPaymentEffects` L44)
- `receipts.ts` (`OrderReceipts` L13)
- `subscription-period/utils.ts`
- `wallet-settlement.ts` (`WalletSettlement` L65)
- `work/index.ts` (`Service` L35)

#### `ecommerce/relations/orders-to-billing-module-payment-intents`

- `wallet-checkout-terms.ts` (`WalletCheckoutTerms` L15)

#### `ecommerce/relations/stores-to-products`

- `address-suggestions.ts` (`Service` L13)
- `bank/index.ts` (`BankOffers` L21)
- `bank/pricing.ts` (`BankPricing` L20)
- `quote/index.ts` (`Service` L59)
- `quote/routing.ts` (`GeoapifyRouting` L31, `QuoteRoutes` L280)

#### `file-storage/models/file`

- `private-content.ts` (`PrivateContent` L52)
- `public-upload.ts` (`PublicUpload` L39)

#### `host/models/page`

- `content/configuration.ts`
- `search/paths.ts`
- `search/utils.ts`
- `seo/content.ts`
- `seo/interface.ts`
- `seo/utils.ts`

#### `rbac/models/execution`

- `maintenance.ts` (`Maintenance` L37)
- `mcp.ts` (`McpWork` L101)
- `operations.ts` (`Operations` L263)
- `provider-connections.ts` (`ProviderConnections` L13)
- `skill-selection.ts` (`SkillSelection` L364)
- `stage-decisions.ts` (`StageDecisions` L30)

#### `rbac/models/permission`

- `http-cache-exclude-routes.ts`
- `sensitive-routes.ts`

#### `rbac/models/subject`

- `authentication/email-and-password/utils.ts` (`RegistrationCredentialError` L3)
- `authentication/ethereum-virtual-machine/challenge.ts` (`Challenge` L49)
- `authentication/oauth/utils.ts`
- `billing/accounts/access.ts` (`WalletAccess` L13)
- `billing/accounts/deposits.ts` (`DepositWallets` L6)
- `billing/accounts/index.ts` (`WalletAccounts` L12)
- `billing/accounts/orders.ts` (`AccountOrders` L27)
- `billing/accounts/overview.ts` (`AccountOverview` L18)
- `billing/open-router.ts`
- `billing/work-ledger.ts` (`InsufficientWorkBalance` L65, `InsufficientStoreWorkBalance` L77, `WorkLedger` L85)
- `billing/work-payment.ts` (`WorkPayment` L34)
- `billing/work-rate.ts` (`WorkRate` L8)
- `blog/article/publication-images.ts` (`PublicationImages` L60)
- `crm/form/notifications.ts` (`FormNotifications` L18)
- `crm/task/index.ts` (`Service` L127)
- `crm/task/stages.ts` (`Service` L39)
- `crm/task/utils.ts`
- `crm/workspace/assignment-candidates.ts` (`Service` L38)
- `crm/workspace/chat-settings.ts` (`Service` L18)
- `crm/workspace/employees.ts` (`Service` L29)
- `crm/workspace/index.ts` (`Service` L57)
- `crm/workspace/order-contents.ts` (`Service` L13)
- `crm/workspace/training.ts` (`EmployeeTrainingUnavailable` L108, `Service` L116)
- `ecommerce/catalog/directories.ts` (`Service` L15)
- `ecommerce/customer-work/cart.ts` (`Service` L34)
- `ecommerce/customer-work/checkout.ts` (`OrderChatCheckout` L40)
- `ecommerce/customer-work/delivery.ts` (`Service` L170)
- `ecommerce/customer-work/index.ts` (`Service` L293)
- `ecommerce/customer-work/knowledge.ts` (`Service` L97)
- `ecommerce/customer-work/media.ts`
- `ecommerce/customer-work/order-summary.ts` (`Service` L23)
- `ecommerce/customer-work/order-support-thread.ts` (`Service` L35)
- `ecommerce/customer-work/product-agent.ts` (`ProductAgent` L5)
- `ecommerce/customer-work/storefront-dialog.ts` (`Service` L180)
- `ecommerce/customer-work/storefront.ts` (`Service` L65)
- `ecommerce/customer-work/utils.ts`
- `ecommerce/order/customer-details/checkout.ts` (`Service` L71)
- `ecommerce/order/customer-details/utils.ts`
- `ecommerce/order/product-roles.ts`
- `ecommerce/order/purchase-attempt.ts` (`PurchaseAttempts` L102)
- `ecommerce/order/purchase-retention.ts` (`PurchaseRetention` L15)
- `ecommerce/order/renewal/wallet.ts` (`WalletRenewal` L195)
- `ecommerce/order/work-expenses.ts` (`Service` L5)
- `ecommerce/order/work/index.ts` (`Service` L48)
- `ecommerce/order/work/receipts.ts` (`LegacyReceipts` L19)
- `ecommerce/order/work/utils.ts`
- `ecommerce/product/store-management/index.ts` (`Service` L53)
- `ecommerce/product/store-management/relations.ts` (`Relations` L120)
- `provider-connections/index.ts` (`AgentCredentialUnavailable` L165, `ProviderConnections` L187)
- `public-contract.ts`
- `social-module/chat/activity.ts` (`Service` L23)
- `social-module/chat/input.ts` (`ChatInput` L47)
- `social-module/chat/message-delivery.ts` (`MessageDelivery` L40)
- `social-module/chat/message-notification.ts` (`MessageNotification` L28)
- `social-module/chat/presence.ts` (`Service` L12)
- `social-module/chat/thread-context.ts` (`Service` L8)
- `social-module/profile/ai/context/interface.ts`
- `social-module/profile/ai/context/utils.ts`
- `social-module/profile/knowledge/personal.ts` (`Service` L17)
- `social-module/profile/knowledge/sources.ts` (`Service` L22)
- `social-module/profile/mcp/exa-client.ts` (`ExaMcpError` L35, `ExaMcpSession` L210)
- `social-module/profile/mcp/sender-session.ts` (`McpSenderSession` L13)
- `social-module/profile/mcp/work-session.ts` (`WorkMcpSession` L5)
- `telegram/buttons.ts` (`TelegramButtons` L47)
- `telegram/customer-work-reply.ts`
- `telegram/forum-topic.ts` (`TelegramForumTopicRejected` L18)
- `telegram/message-delivery.ts` (`TelegramMessageDelivery` L16)
- `telegram/storefront.ts` (`Service` L16)

#### `rbac/relations/subjects-to-roles`

- `role-revocation.ts` (`Service` L72)

### Совпавший путь Startup с прямым реэкспортом базового класса

У этих операций есть файл Startup, но он использует класс непосредственно из Singlepage.

- `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/startup/social-module/chat/ownership.ts` — пара к `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/chat/ownership.ts`.
- `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/startup/social-module/chat/settings.ts` — пара к `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/chat/settings.ts`.

## 3. Прочие backend-части активных сущностей

Все 213 рабочих bootstrap имеют публичные DI imports. Отдельные элементы сборки и хранилища приведены здесь, включая файлы за пределами шести основных ролей.

### Дополнительные API-файлы и каталоги

| Сущность | Дополнительные пути от `backend/app/api/src/lib/` |
| --- | --- |
| `agent/models/agent` | `di.ts` |
| `billing/models/payment-intent` | `service/module.ts` |
| `billing/relations/payment-intents-to-currencies` | `service/module.ts` |
| `billing/relations/payment-intents-to-invoices` | `service/module.ts` |
| `blog/models/article` | `service/module.ts` |
| `blog/models/category` | `service/module.ts` |
| `blog/models/widget` | `service/module.ts` |
| `blog/relations/categories-to-articles` | `service/module.ts` |
| `blog/relations/widgets-to-articles` | `service/module.ts` |
| `blog/relations/widgets-to-categories` | `service/module.ts` |
| `broadcast/models/channel` | `di.ts`, `repository/delivery.ts`, `service/module.ts` |
| `broadcast/models/message` | `di.ts` |
| `broadcast/relations/channels-to-messages` | `service/module.ts` |
| `crm/models/form` | `service/module.ts` |
| `crm/models/funnel` | `service/module.ts` |
| `crm/models/input` | `service/module.ts` |
| `crm/models/option` | `service/module.ts` |
| `crm/models/step` | `service/module.ts` |
| `crm/models/widget` | `service/module.ts` |
| `crm/relations/forms-to-requests` | `service/module.ts` |
| `crm/relations/forms-to-steps` | `service/module.ts` |
| `crm/relations/inputs-to-options` | `service/module.ts` |
| `crm/relations/steps-to-inputs` | `service/module.ts` |
| `crm/relations/widgets-to-forms` | `service/module.ts` |
| `ecommerce/models/attribute` | `service/module.ts` |
| `ecommerce/models/attribute-key` | `service/module.ts` |
| `ecommerce/models/category` | `service/module.ts` |
| `ecommerce/models/order` | `di.ts`, `service/module.ts` |
| `ecommerce/models/product` | `di.ts`, `service/module.ts` |
| `ecommerce/models/store` | `service/module.ts` |
| `ecommerce/models/widget` | `service/module.ts` |
| `ecommerce/relations/attribute-keys-to-attributes` | `service/module.ts` |
| `ecommerce/relations/categories-to-products` | `service/module.ts` |
| `ecommerce/relations/orders-to-billing-module-payment-intents` | `di.ts` |
| `ecommerce/relations/orders-to-products` | `di.ts`, `service/module.ts` |
| `ecommerce/relations/products-to-attributes` | `service/module.ts` |
| `ecommerce/relations/stores-to-attributes` | `service/module.ts` |
| `ecommerce/relations/stores-to-orders` | `service/module.ts` |
| `ecommerce/relations/stores-to-products` | `di.ts`, `service/module.ts` |
| `ecommerce/relations/stores-to-products-to-attributes` | `service/module.ts` |
| `ecommerce/relations/stores-to-products-to-stores-to-products` | `di.ts` |
| `ecommerce/relations/widgets-to-categories` | `service/module.ts` |
| `ecommerce/relations/widgets-to-products` | `service/module.ts` |
| `ecommerce/relations/widgets-to-stores` | `service/module.ts` |
| `file-storage/models/widget` | `service/module.ts` |
| `file-storage/relations/widgets-to-files` | `service/module.ts` |
| `host/models/layout` | `service/module.ts` |
| `host/models/metadata` | `service/module.ts` |
| `host/models/page` | `repository/indexing.ts`, `repository/search.ts`, `service/module.ts` |
| `host/models/widget` | `service/module.ts` |
| `host/relations/layouts-to-widgets` | `service/module.ts` |
| `host/relations/pages-to-layouts` | `service/module.ts` |
| `host/relations/pages-to-metadata` | `service/module.ts` |
| `host/relations/pages-to-widgets` | `service/module.ts` |
| `knowledge/models/source` | `service/module.ts` |
| `knowledge/relations/sources-to-chunks` | `service/module.ts` |
| `notification/models/notification` | `service/module.ts` |
| `notification/models/topic` | `service/module.ts` |
| `notification/relations/notifications-to-templates` | `service/module.ts` |
| `notification/relations/topics-to-notifications` | `service/module.ts` |
| `rbac/models/permission` | `service/module.ts` |
| `rbac/models/role` | `service/module.ts` |
| `rbac/models/subject` | `di.ts`, `service/module.ts` |
| `rbac/models/widget` | `service/module.ts` |
| `rbac/relations/roles-to-permissions` | `service/module.ts` |
| `rbac/relations/subjects-to-actions` | `service/module.ts` |
| `rbac/relations/subjects-to-identities` | `service/module.ts` |
| `rbac/relations/subjects-to-roles` | `service/module.ts` |
| `social/models/attribute-key` | `service/module.ts` |
| `social/models/chat` | `service/module.ts` |
| `social/models/message` | `service/module.ts` |
| `social/models/profile` | `service/module.ts` |
| `social/models/skill` | `service/module.ts` |
| `social/models/thread` | `service/module.ts` |
| `social/models/widget` | `service/module.ts` |
| `social/relations/attribute-keys-to-attributes` | `service/module.ts` |
| `social/relations/chats-to-actions` | `service/module.ts` |
| `social/relations/chats-to-messages` | `service/module.ts` |
| `social/relations/chats-to-threads` | `service/module.ts` |
| `social/relations/profiles-to-actions` | `service/module.ts` |
| `social/relations/profiles-to-attributes` | `service/module.ts` |
| `social/relations/profiles-to-chats` | `service/module.ts` |
| `social/relations/profiles-to-messages` | `service/module.ts` |
| `social/relations/profiles-to-skills` | `service/module.ts` |
| `social/relations/threads-to-actions` | `service/module.ts` |
| `social/relations/threads-to-messages` | `service/module.ts` |
| `website-builder/models/button` | `service/module.ts` |
| `website-builder/models/buttons-array` | `service/module.ts` |
| `website-builder/models/feature` | `service/module.ts` |
| `website-builder/models/logotype` | `service/module.ts` |
| `website-builder/models/slide` | `service/module.ts` |
| `website-builder/models/slider` | `service/module.ts` |
| `website-builder/models/widget` | `repository/publication-material.ts`, `service/module.ts` |
| `website-builder/relations/buttons-arrays-to-buttons` | `service/module.ts` |
| `website-builder/relations/features-to-buttons-arrays` | `service/module.ts` |
| `website-builder/relations/sliders-to-slides` | `service/module.ts` |
| `website-builder/relations/slides-to-buttons-arrays` | `service/module.ts` |
| `website-builder/relations/widgets-to-buttons-arrays` | `service/module.ts` |
| `website-builder/relations/widgets-to-features` | `service/module.ts` |
| `website-builder/relations/widgets-to-logotypes` | `service/module.ts` |
| `website-builder/relations/widgets-to-sliders` | `service/module.ts` |

`service/module.ts` — реестр зависимостей владельца, `di.ts` — токены и/или типы внедрения. Файлы `repository/*` из таблицы — дополнительные операции трёх репозиториев без разбивки на слои.

### Middleware сущностей

Эти пакеты объявляют и экспортируют middleware конкретной сущности без Singlepage/Startup. Пути относятся к `backend/app/middlewares/src/lib/` указанной сущности.

#### `agent/models/agent`

- `agent-run/index.ts`
- `cron-tick/index.ts`

#### `file-storage/models/file`

- `request-body-fits-upload-limit/index.ts`
- `require-operator/index.ts`

#### `rbac/models/execution`

- `cron-tick/index.ts`

#### `rbac/models/subject`

- `request-authenticated-admin/index.ts`
- `request-customer-work-chat/index.ts`
- `request-operator-secret/index.ts`
- `request-password-attempts/index.ts`
- `request-profile-subject-is-owner/index.ts`
- `request-rate-limit/index.ts`
- `request-record-creation/index.ts`
- `request-signed-in-subject/index.ts`
- `request-social-module-thread-belongs-to-chat/index.ts`
- `request-subject-can-manage-chat-agent-profile/index.ts`
- `request-subject-is-owner/index.ts`
- `request-subject-owns-ecommerce-module-order/index.ts`
- `request-subject-owns-identity/index.ts`
- `request-subject-owns-social-module-chat/index.ts`

### Дополнительные database-файлы

У всех 213 активных схем имеются плоские `schema.ts`, `index.ts`, `config.ts`, `migrate.ts`, а также миграции. Список других TS-файлов уровня database, помимо двух слоистых registries Fields и Constraints, приведён отдельно.

| Сущность | Пути от `backend/repository/database/src/lib/` |
| --- | --- |
| `billing/relations/wallets-to-currencies` | `install-wallet-policy.ts` |
| `ecommerce/relations/attributes-to-billing-module-currencies` | `protect-bank-price-history.ts` |
| `ecommerce/relations/stores-to-products` | `settings.ts` |
| `ecommerce/relations/stores-to-products-to-attributes` | `protect-bank-price-history.ts` |
| `rbac/models/permission` | `install-record-permissions.ts` |
| `rbac/relations/roles-to-permissions` | `legacy-conditions.ts` |
| `rbac/relations/subjects-to-billing-module-wallets` | `install-default-wallet.ts` |

### Общие файлы на уровне entity frontend/component и SDK model

Публичный registry и его типы входят в механизм наследования UI. В нескольких сущностях рядом с ними лежат отдельные вспомогательные файлы без собственных слоёв. SDK model у всех 213 сущностей имеет плоский корневой контракт; следующий перечень также фиксирует его дополнительные TS-файлы (кроме `index.ts`). Парные JSON-словари обозначены P в основной матрице.

| Сущность | Файлы относительно entity root |
| --- | --- |
| `broadcast/models/channel` | `sdk/model/src/lib/delivery.ts` |
| `crm/models/funnel` | `sdk/model/src/lib/workflow.ts` |
| `crm/models/request` | `sdk/model/src/lib/submission.ts` |
| `crm/models/stage` | `sdk/model/src/lib/workflow.ts` |
| `crm/models/task` | `sdk/model/src/lib/workflow.ts` |
| `crm/relations/tasks-to-stages` | `sdk/model/src/lib/workflow.ts` |
| `ecommerce/models/order` | `sdk/model/src/lib/status.ts`, `sdk/model/src/lib/subscription-interval.ts`, `sdk/model/src/lib/wallet-settlement.ts`, `sdk/model/src/lib/work.ts` |
| `ecommerce/relations/orders-to-crm-module-tasks-to-stages` | `sdk/model/src/lib/workflow.ts` |
| `ecommerce/relations/stores-to-crm-module-funnels` | `sdk/model/src/lib/workflow.ts` |
| `ecommerce/relations/stores-to-products` | `sdk/model/src/lib/address-suggestions.ts`, `sdk/model/src/lib/bank.ts`, `sdk/model/src/lib/price-formula-parameters.ts`, `sdk/model/src/lib/quote.ts`, `sdk/model/src/lib/retail-offer.ts`, `sdk/model/src/lib/settings.ts`, `sdk/model/src/lib/store-offers-for-product.ts` |
| `host/models/metadata` | `sdk/model/src/lib/seo.ts` |
| `host/models/page` | `sdk/model/src/lib/content.ts`, `sdk/model/src/lib/indexing.ts`, `sdk/model/src/lib/search.ts`, `sdk/model/src/lib/seo.ts` |
| `rbac/models/role` | `sdk/model/src/lib/public-resource-ids.ts` |
| `rbac/models/subject` | `sdk/model/src/lib/ai-execution-action.ts`, `sdk/model/src/lib/ai-reaction-request.ts`, `sdk/model/src/lib/ai-thread-context.ts`, `sdk/model/src/lib/ai-thread-preferences.ts`, `sdk/model/src/lib/article-access.ts`, `sdk/model/src/lib/attached-product.ts`, `sdk/model/src/lib/blog-article-create.ts`, `sdk/model/src/lib/blog-article-private-files.ts`, `sdk/model/src/lib/blog-publication-paths.ts`, `sdk/model/src/lib/blog-publication-products.ts`, `sdk/model/src/lib/blog-publications.ts`, `sdk/model/src/lib/chat-access.ts`, `sdk/model/src/lib/crm-task.ts`, `sdk/model/src/lib/crm-workspace.ts`, `sdk/model/src/lib/customer-order.ts`, `sdk/model/src/lib/customer-work.ts`, `sdk/model/src/lib/ecommerce-cart-selection.ts`, `sdk/model/src/lib/ecommerce-catalog.ts`, `sdk/model/src/lib/ecommerce-product-purchase.ts`, `sdk/model/src/lib/order-work.ts`, `sdk/model/src/lib/protected-file.ts`, `sdk/model/src/lib/provider-connections.ts`, `sdk/model/src/lib/route.ts`, `sdk/model/src/lib/store-catalog-directories.ts`, `sdk/model/src/lib/store-product-relations.ts`, `sdk/model/src/lib/storefront.ts`, `sdk/model/src/lib/telegram-command-topic.ts`, `sdk/model/src/lib/telegram-personal-ai-agent.ts`, `sdk/model/src/lib/token-revocation.ts`, `sdk/model/src/lib/wallet-accounts.ts` |
| `rbac/models/widget` | `frontend/component/src/lib/select-inputs.ts` |
| `rbac/relations/widgets-to-website-builder-module-widgets` | `frontend/component/src/lib/presentation.ts` |
| `social/models/action` | `sdk/model/src/lib/chat-action.ts` |
| `social/models/message` | `sdk/model/src/lib/chat-message.ts`, `sdk/model/src/lib/system-message-metadata.ts` |
| `social/models/profile` | `sdk/model/src/lib/author.ts`, `sdk/model/src/lib/mcp-servers.ts`, `sdk/model/src/lib/plain-text.ts` |
| `social/models/thread` | `sdk/model/src/lib/metadata-namespace.ts`, `sdk/model/src/lib/primary-thread.ts` |
| `website-builder/relations/widgets-to-buttons-arrays` | `frontend/component/src/lib/presentation.ts` |

## 4. Модульные приложения и композиции

Модульные приложения находятся в `libs/modules/<module>/backend/app/api/src/lib/`. Каждый из 15 модулей имеет плоские `app.ts`, `bootstrap.ts`, `apps.ts`, `modules.ts`, `services.ts` и `content.ts`. Это реальные 90 файлов уровня модулей; для них текущая структура не заводит отдельные слои. В таблице — дополнительно обнаруженные файлы и рабочие каталоги верхнего уровня (без тестов).

| Модуль | App | Bootstrap | Apps | Modules | Services | Content | Дополнительные части |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `agent` | F | F | F | F | F | F | — |
| `analytic` | F | F | F | F | F | F | — |
| `billing` | F | F | F | F | F | F | — |
| `blog` | F | F | F | F | F | F | — |
| `broadcast` | F | F | F | F | F | F | — |
| `crm` | F | F | F | F | F | F | — |
| `ecommerce` | F | F | F | F | F | F | — |
| `file-storage` | F | F | F | F | F | F | — |
| `host` | F | F | F | F | F | F | `content-modules.ts`, `middlewares.ts` |
| `knowledge` | F | F | F | F | F | F | `composition`, `configuration.ts`, `embedding`, `generation`, `indexer`, `llm-gateway-error.ts`, `middlewares.ts`, `models`, `service`, `types.ts` |
| `notification` | F | F | F | F | F | F | — |
| `rbac` | F | F | F | F | F | F | `composition.ts` |
| `social` | F | F | F | F | F | F | `middlewares.ts` |
| `startup` | F | F | F | F | F | F | — |
| `website-builder` | F | F | F | F | F | F | — |

Модуль Knowledge имеет слоистый `service/{singlepage,startup}/` и публичный `service/index.ts`, включая парные `materials.ts` и `media.ts`, опубликованные отдельными файлами. Другие каталоги модульной композиции Knowledge перечислены в таблице.

### Модульные UI-каталоги

У каждого модуля есть собственная UI-композиция по пути `libs/modules/<module>/frontend/component/src/lib/`. В ней отсутствует общий корневой `singlepage/startup` registry. Ниже перечислены все её непосредственные рабочие каталоги.

| Модуль | Каталоги и файлы |
| --- | --- |
| `agent` | `admin`, `admin-v2`, `app` |
| `analytic` | `admin`, `admin-v2`, `app` |
| `billing` | `admin`, `admin-v2`, `app` |
| `blog` | `admin`, `admin-v2`, `app`, `provider` |
| `broadcast` | `admin`, `admin-v2`, `app` |
| `crm` | `admin`, `admin-v2`, `app` |
| `ecommerce` | `admin`, `admin-v2`, `app` |
| `file-storage` | `admin`, `admin-v2`, `app` |
| `host` | `admin`, `admin-v2` |
| `knowledge` | `admin`, `admin-v2`, `app` |
| `notification` | `admin`, `admin-v2`, `app` |
| `rbac` | `admin`, `admin-v2`, `app`, `provider` |
| `social` | `admin`, `admin-v2`, `app` |
| `startup` | `admin`, `admin-v2`, `app` |
| `website-builder` | `admin`, `admin-v2`, `app` |

У всех 15 модулей есть `admin-v2/relations/singlepage.tsx`, `index.ts` и `catalog.ts`, а `startup.ts` или `startup.tsx` пока отсутствуют. Генератор поддерживает необязательное проектное переопределение, при наличии Startup объединяет реестры (`tools/runtime/admin-relation-catalog.ts:757-770`). У billing, crm, ecommerce, host и rbac дополнительно определён `metadata.ts`, `startup-metadata.ts` отсутствует у всех 15. Генерация читает metadata в порядке базового и проектного источника (`:81-113`).

Knowledge также имеет три отдельные плоские SDK-пакета `libs/modules/knowledge/sdk/{model,client,server}` для действий модуля. RBAC содержит модульный database API и миграции в `libs/modules/rbac/backend/repository/database/`.

### Детали дополнительных модульных backend-файлов

В таблице ниже приведены конкретные файлы в плоских каталогах, отмеченных в разделе 4. Путь каждой сущности начинается с `libs/modules/<module>/backend/app/api/src/lib/`.

| Модуль | Файлы вне общих шести entrypoints и слоистого Knowledge Service |
| --- | --- |
| host | `content-modules.ts`, `middlewares.ts` |
| knowledge | `composition/attachment-mutation.ts`, `composition/index.ts`, `composition/source.ts`, `configuration.ts`, `embedding/index.ts`, `generation/index.ts`, `indexer/chunker/index.ts`, `indexer/cli.ts`, `indexer/content-discovery/index.ts`, `indexer/index.ts`, `llm-gateway-error.ts`, `middlewares.ts`, `models/index.ts`, `service/utils.ts`, `types.ts` |
| rbac | `composition.ts` |
| social | `middlewares.ts` |

У Knowledge `service/{materials,media}.ts` экспортируют соответствующие классы Startup и типы Singlepage. Это действующие публичные прокси. У остальных файлов в таблице отдельных слоёв нет. Модульный RBAC database, путь `libs/modules/rbac/backend/repository/database/src/lib/`, содержит пять плоских операций `identity-natural-key-repair.ts`, `repair-natural-keys.ts`, `natural-key-repair.ts`, `retire-chat-tariff.ts` и `telegram-natural-key-repair.ts`.

Из 213 entity bootstrap 14 имеют специальные DI-биндинги. Их полные пути выводятся из таблицы, префикс `libs/modules/`, суффикс `/backend/app/api/src/lib/bootstrap.ts`.

| Сущность | Значимый диапазон строк |
| --- | --- |
| `agent/models/agent` | 18-43 |
| `broadcast/models/channel` | 24-30 |
| `broadcast/models/message` | 24-33 |
| `ecommerce/models/order` | 20-117 |
| `ecommerce/models/product` | 25-33 |
| `ecommerce/relations/orders-to-billing-module-payment-intents` | 27-37 |
| `ecommerce/relations/orders-to-products` | 27-40 |
| `ecommerce/relations/stores-to-products` | 71-84 |
| `ecommerce/relations/stores-to-products-to-stores-to-products` | 26-47 |
| `host/models/page` | 31 |
| `knowledge/models/source` | 21-36 |
| `knowledge/relations/sources-to-file-storage-module-files` | 21-38 |
| `rbac/models/subject` | 18-229 |
| `rbac/relations/subjects-to-roles` | 21-33 |

Для `agent/models/agent` и `ecommerce/models/order` имя публичного объекта владельца — `agentBootstrap` и `orderBootstrap` соответственно. У обеих сущностей есть `createService`. 97 сущностей имеют дополнительный `service/module.ts` (полный перечень в разделе 3). Из них 96 несут marker генерации, CRM Funnel поддерживает собственную реализацию. `libs/modules/crm/models/funnel/backend/app/api/src/lib/service/module.ts:1-19`.

### Дополнительные frontend и Markdown расхождения

Публичные registries всех 185 существующих component пакетов объединяют оба слоя. В 4 Singlepage-файлах локальный `variant` не добавлен в соответствующие `variants.ts` и объединение `IComponentProps`. Полные пути ниже, префикс `libs/modules/`.

| Файл | Строка |
| --- | ---: |
| `rbac/models/widget/frontend/component/src/lib/singlepage/subject/authentication/email-and-password/authentication-form-default/interface.ts` | 8 |
| `rbac/models/subject/frontend/component/src/lib/singlepage/social-module/profile/chat/delete/interface.ts` | 6 |
| `rbac/models/subject/frontend/component/src/lib/singlepage/identity/create-default/interface.ts` | 8 |
| `host/relations/pages-to-metadata/frontend/component/src/lib/singlepage/default/interface.ts` | 8 |

Через публичный registry эти варианты недоступны. Они объявлены локально; необходимость их использования предстоит подтвердить по потребителям.

Найдены пять сущностей, у которых `frontend/component/src/index.ts` дополнительно экспортирует Singlepage компоненты или helpers напрямую. Это отдельные публичные имена вне `variant` registry; для них потенциальное переопределение требует проверки потребителей.

- `libs/modules/blog/models/article/frontend/component/src/index.ts:3`
- `libs/modules/file-storage/models/file/frontend/component/src/index.ts:2`
- `libs/modules/rbac/models/subject/frontend/component/src/index.ts:7-12`
- `libs/modules/social/models/profile/frontend/component/src/index.ts:3-8`
- `libs/modules/website-builder/models/widget/frontend/component/src/index.ts:2-7`

Из объявленных SDK-вариантов девять не имеют требуемой папки и регистрации Markdown Singlepage. У каждой строки SDK variant определён в `sdk/model/src/lib/index.ts`; отсутствующая пара файлов имеет вид `frontend/markdown/src/lib/singlepage/<variant>/{index.ts,Markdown.ts}`, также отсутствует соответствующая запись `variants.ts`. Префикс пути `libs/modules/`.

| Сущность | Variant | SDK line |
| --- | --- | ---: |
| `blog/relations/articles-to-ecommerce-module-products` | `access` | 17-18 |
| `blog/relations/articles-to-file-storage-module-files` | `inline-image` | 17-22 |
| `file-storage/models/file` | `publication-inline-image` | 18,34 |
| `host/models/page` | `redirect` | 19 |
| `rbac/relations/roles-to-ecommerce-module-products` | `permanent` | 17 |
| `rbac/relations/subjects-to-blog-module-articles` | `publication` | 17-21 |
| `rbac/relations/subjects-to-file-storage-module-files` | `publication-owner` | 17-18 |
| `rbac/relations/subjects-to-roles` | `permanent` | 17 |
| `social/relations/profiles-to-ecommerce-module-products` | `publication` | 17-18 |

Публичное чтение Markdown зависит от явной policy и разрешений пользователя. Само появление отсутствующего scaffold не должно публиковать материалы: `.agents/contracts/engineering/frontend-components.md:179-224`. У 43 custom SDK model roots нет объявленного массива saved variants. Генератор для таких контрактов создаёт только `default` и `hidden` согласно `tools/plugins/sps-generator-plugin/src/utils/service-registries/markdown/sdk-variants.ts:160-170` и `markdown/index.ts:120-144`.

## 5. Общие библиотеки и middleware вне доменных модулей

Перечислены все 20 Nx packages под `libs/shared`. У каждой строки собственный `src/index.ts` и реализация в `src/lib/`. Для общего кода SPS отсутствие class-level Startup фиксируется как состояние исходного пакета. Модульные классы, переопределяющие эти primitives, учтены в разделе 1.

| Пакет от `libs/shared/` | Состояние |
| --- | --- |
| `backend/api` | Плоские базовые App, ModuleApp, RESTController, CRUDService, DatabaseRepository, Configuration, DI и общие handler-классы. |
| `backend/database/config` | Плоская конфигурация БД. |
| `backend/utils` | Плоская библиотека утилит. |
| `configuration` | Слоистые настройки с особенностью internationalization (ниже). |
| `frontend/api` | Плоские frontend transport, Markdown runtime и вспомогательные primitives. |
| `frontend/client/api` | Плоская client SDK factory. |
| `frontend/client/hooks` | Плоские общие hooks. |
| `frontend/client/pdf` | Плоская PDF-библиотека. |
| `frontend/client/store` | Плоское состояние клиента. |
| `frontend/client/utils` | Плоские клиентские утилиты. |
| `frontend/client/web3` | Плоская Web3 интеграция. |
| `frontend/components` | Только `singlepage` общих UI-реализаций, корень экспортирует его прямо. |
| `frontend/server/api` | Плоская server SDK factory. |
| `frontend/server/utils` | Плоские серверные утилиты. |
| `hooks` | Плоский barrel общих hooks. |
| `third-parties` | Плоские адаптеры. |
| `ui/aceternity` | Плоская UI-библиотека. |
| `ui/adapter` | Реестр слоистого Error Boundary, остальные общие реализации плоские. |
| `ui/shadcn` | Плоская UI-библиотека. |
| `utils` | Две существующие слоистые утилиты, одна только Singlepage; прочие общие утилиты плоские. |

Точные существующие именные точки расширения внутри трёх shared packages:

| Путь | Слои и подключение |
| --- | --- |
| `libs/shared/configuration/src/lib/robots` | `singlepage.ts`, `startup.ts`, публичный `index.ts` объединяет данные. |
| `libs/shared/configuration/src/lib/agent-skills` | `singlepage.ts`, `startup.ts`, `index.ts`. |
| `libs/shared/configuration/src/lib/user-stories/subject-authentication` | `singlepage.ts`, `startup.ts`, `index.ts`. |
| `libs/shared/configuration/src/lib/internationalization` | Базовый список языков в `index.ts:3-12`, Startup в `startup.ts`; объединение по code `index.ts:14-27`. Отдельного `singlepage.ts` нет, проектный слой фактически действует. |
| `libs/shared/utils/src/lib/topics` | `singlepage.ts`, `startup.ts`, порядок применения в `index.ts:36-37,291,297`. |
| `libs/shared/utils/src/lib/telegram-bot-service-messages` | `singlepage.ts`, `startup.ts`, Startup объединяет base, публичный `index.ts:1`. |
| `libs/shared/utils/src/lib/ai-response-text` | Только `singlepage.ts`, публичный barrel экспортирует его напрямую (`libs/shared/utils/src/index.ts:31`). Самостоятельного Startup-файла нет. |
| `libs/shared/ui/adapter/src/lib/wrappers/error-boundary/error` | `singlepage/index.tsx`, `startup/index.tsx`, корень объединяет variants (`index.ts:1-22`). Тип `IError.variant` ограничен значением `simple` (`index.ts:5-7`); замена имеющегося ключа поддерживается. |

В `libs/shared/frontend/components/src/lib/singlepage/` существуют 12 семейств общих компонентов `admin`, `admin-v2`, `analytics-link`, `default`, `errors`, `find`, `find-by-id`, `hidden`, `reader`, `skeletons`, `store-management-table`, `subject-default`. Соответствующего `startup/` нет. Публичный `src/lib/index.ts:1` экспортирует `./singlepage`. Это шаблоны, которые используют слоистые entity components.

Все 3 инфраструктурных provider packages плоские и имеют непосредственный `src/index.ts`:

- `libs/providers/db` — Drizzle и Consistency.
- `libs/providers/file-storage` — выбранный по конфигурации provider local/Vercel Blob/AWS S3 (`src/lib/index.ts:9-53`).
- `libs/providers/kv` — Redis/Vercel KV (`src/lib/index.ts:5-25`).

Все 11 глобальных middleware экспортируются из `libs/middlewares/src/lib/index.ts:1-50`. Классы реализации плоские. Четыре из них дополнительно имеют отдельную пару `routes/{singlepage,startup}.ts` и `routes/index.ts` для проектных правил.

| Middleware от `libs/middlewares/src/lib/` | Расширение правил |
| --- | --- |
| `actions-logger` | `routes/{singlepage,startup}.ts` |
| `is-authorized` | `routes/{singlepage,startup}.ts` |
| `observer` | `routes/{singlepage,startup}.ts` |
| `revalidation` | `routes/{singlepage,startup}.ts` |
| `api-rate-limit` | Плоский |
| `consistency` | Плоский |
| `http-cache` | Плоский |
| `operator-secret` | Плоский |
| `operator-secret-attempts` | Плоский |
| `request-id` | Плоский |
| `search-indexing` | Плоский |

У четырёх pairs фактический выбор правил идёт через переданные options, Startup и Singlepage (`libs/middlewares/src/lib/actions-logger/routes/index.ts:14-25`). Пары middleware конкретных сущностей рассмотрены в разделе 3.

## 6. Приложения, Studio и инструменты

Проверены все девять существующих `apps/`. Для приложений инвентаризируются их корневые entrypoints и проектные точки расширения. Служебные команды, манифесты, транспорт, тесты, assets и драйверы указаны по семейству и владельцу. Это показывает, где сегодня проектная настройка достигается непосредственным редактированием файлов или конфигурацией.

| Приложение | Текущие точки входа и слои |
| --- | --- |
| `apps/api` | `app.ts`, `server.ts`, `env.ts`, `content-modules.ts` плоские. `app.ts:23-69,102-146` собирает подмодули и глобальные middleware; `content-modules.ts:1-6` generated registry. |
| `apps/host` | Плоская Next.js композиция `app/`, `proxy.ts`, `src/components/`, конфигурация и стили. Три generator registries имеют слои (ниже). |
| `apps/mcp` | Плоские `index.ts`, `http.ts`, `actions.ts`, `content-management.ts`, `env.ts`, `lib/`; регистрируют транспорт и инструменты (см. `actions.ts:10-28`, `content-management.ts:12-49`). |
| `apps/openapi` | Плоские `app.ts`, `server.ts`, `env.ts`, `apps/`, `components/`, `third-parties/`, `openapi.yaml`; `app.ts:7-14,57-87` публикует файлы и маршруты. |
| `apps/telegram` | `app.ts`, `server.ts`, `env.ts`, `src/lib/{app,bootstrap,controller,apps,telegram-bot,telegram-voice-message,telegram-storefront,startup}.ts` плоские. `src/lib/service/` имеет оба слоя. `src/lib/startup.ts` — запуск transport, по имени не является слоем проектного наследования. |
| `apps/llm` | `main.py`, `config.py`, `routers/`, `services/` плоские; `singlepage/` + `startup/` содержат GatewayService и конфигурируемый каталог; часть legacy audio вызывает напрямую `services/openai/{whisper,postprocess}`. |
| `apps/db` | Dockerfile, compose, shell-скрипты окружения, создания ролей, dump/migrate — непосредственная конфигурация инфраструктуры. |
| `apps/redis` | Dockerfile, compose и shell-скрипты окружения/старта — непосредственная конфигурация инфраструктуры. |
| `apps/studio` | `modules`, `workspace`, `runnable`, `runtime`, `.storybook`, `foundations`, инвентари и манифесты. Существующие слои и шесть отсутствующих модельных scaffold подробно ниже. |

### Host

Все три отображаемые страницы/лейауты представляют собой composition entrypoints без собственных слоёв: `apps/host/app/[language]/[[...url]]/page.tsx`, `apps/host/app/[language]/admin/[[...url]]/page.tsx`, `apps/host/app/[language]/layout.tsx`.

Все 12 маршрутов (относительно `apps/host/app/`):

- `.well-known/agent-skills/[skill]/SKILL.md/route.ts`
- `.well-known/agent-skills/index.json/route.ts`
- `.well-known/ai-catalog.json/route.ts`
- `.well-known/api-catalog/route.ts`
- `.well-known/mcp/server-card.json/route.ts`
- `api/email-generator/index.html/route.tsx`
- `api/image-generator/image.png/route.tsx`
- `api/private-media/[...media]/route.ts`
- `api/revalidate/route.ts`
- `api/telegram-generator/route.tsx`
- `robots.txt/route.ts`
- `sitemap.xml/route.ts`

Для Email, Image и Telegram generator имеются следующие отдельные двухслойные реестры. Их `variants.ts:1-7` объединяет Singlepage и Startup, Startup registry пуст по состоянию HEAD. Типы props объединяются через union, поэтому несовместимое изменение типа props существующего ключа требует дополнительного подтверждения (сравнить `interface.ts:1-4` или у Telegram `:1-6` и `apps/host/README.md:243-249`).

| Registry root от `apps/host/app/api/` | Singlepage variants |
| --- | ---: |
| `email-generator/index.html/component` | 8 |
| `image-generator/image.png/component` | 3 |
| `telegram-generator/response` | 6 |

Host имеет документированные прямые проектные изменения темы и шрифтов (`apps/host/README.md:32-49`). Точки в текущем дереве:

- `apps/host/styles/presets/shadcn.ts` и базовое оформление темы;
- `apps/host/styles/fonts.css`;
- `apps/host/app/fonts.tsx`;
- `apps/host/styles/tailwind.css`;
- `apps/host/styles/fonts/Default/` и `apps/host/styles/fonts/Primary/`.

Отдельного слоя Startup для этих исходников нет. Документация описывает замену файлов шрифтов и настройку CSS variables непосредственно в проектной копии Host.

### Telegram и LLM

Telegram `src/lib/app.ts:10-13,23-29` импортирует Service из публичного слоя, вручную создаёт Service и Controller. `src/lib/controller.ts:1-26` и `src/lib/app.ts:15-30` — плоские классы. `src/lib/bootstrap.ts:10-15` регистрирует App и ExceptionFilter. В `src/lib/service/{singlepage,startup}/index.ts` и `src/lib/service/index.ts` уже реализовано наследование Service.

LLM использует `apps/llm/singlepage/{service,catalog,providers,schemas,results,errors}.py` и `apps/llm/startup/{service,catalog}.py`. `startup/service.py:1-34` создаёт GatewayService с проектным каталогом. Остальные перечисленные Python-модули Singlepage не имеют отдельных одноимённых Startup-файлов. Это проектное расширение через фабрику и данные; `main.py:5-6,28-31` монтирует роутеры. `routers/openai/audio.py:11-24,38-50` использует legacy обработчики из `services/openai/{whisper,postprocess}`. В отличие от остальных gateway маршрутов, этот путь минует фабрику startup service.

### Studio и Workspace

В `apps/studio/modules/<module>/<name>/` найдено 65 модельных/component registries с обоими слоями и публичными `index.ts`, `variants.ts`, `interface.ts`. 61 соответствует текущим production models, четыре дополнительных — `blog/tag`, `ecommerce/cart`, `shared/icon`, `shared/toast` (Studio-only). Кроме того, `crm/shared` и `shared/metadata-editor` содержат плоские вспомогательные UI-компоненты.

У шести production models отсутствуют Studio registries целиком (оба слоя и публичные точки входа):

- `apps/studio/modules/billing/transaction/`
- `apps/studio/modules/billing/wallet/`
- `apps/studio/modules/crm/funnel/`
- `apps/studio/modules/crm/stage/`
- `apps/studio/modules/crm/task/`
- `apps/studio/modules/rbac/execution/`

Коллектор модели в `tools/studio/design-system/inventory.ts:307-309,351-375` включает эти production contracts; `validate.ts:380-387` имеет проверку недостающих каталогов. `apps/studio/inventory/modules.generated.json:4-10` отражает 61 сущность при 67 production models. Это существующее расхождение инвентаря, генерация и изменение worker-файлов в исследовании не запускались.

Workspace уже имеет 11 именованных пар Singlepage/Startup относительно `apps/studio/workspace`:

| Sources | Пара |
| --- | --- |
| `brief`, `strategy`, `brand`, `design` | `{singlepage,startup}.md` (4) |
| `assets` | `{singlepage,startup}.yaml` |
| `design` | `{singlepage,startup}/layout.yaml` |
| `products` | `{singlepage,startup}/catalog.yaml` |
| `styles` | `{singlepage,startup}.css` |
| `utils/index` | `{singlepage,startup}.yaml` |
| `utils/pre-development` | `{singlepage,startup}.yaml` |
| `utils/pre-development/github` | `{singlepage,startup}.yaml` |

`utils/config.yaml:1-4` определяет правила выбора слоя, `tools/studio/workspace/loader.ts:385-395,556-588` разрешает наследование в памяти. В Startup отсутствуют принятые собственные assets, каталог продуктов пуст. Документные registries при этом присутствуют. Продукты `products/<layer>/<id>` принадлежат конкретному слою и не копируются из фреймворка. В `products/singlepage/ai-chat/website/Preview/components` 17 локальных preview component dirs определены только в Singlepage. Это слой конкретного продукта согласно описанию Studio, `apps/studio/README.md:339-352`.

Папки `apps/studio/runnable/{singlepage,startup}` содержат самостоятельные прототипы. Singlepage включает `admin-v2`, `admin-panel-redesign-html`, `examples/basic-html`; Startup включает `singlepagestartup`. `apps/studio/runtime/assets/images/singlepage` — библиотека активов слоя; собственного набора Startup в runtime нет. Контракт asset ownership и `runnable` описан в `apps/studio/README.md:515-529` и `apps/studio/runnable/README.md:26-55`.

### Инструменты и root-конфигурация

В репозитории десять директорий `tools`: `agents`, `deployer`, `dev`, `mcp`, `plugins`, `runtime`, `singlepagestartup`, `studio`, `testing`, `upstream`. Их scripts, entrypoints и runner-конфигурации используют прямые импорты; генератор моделей и relations содержит слоистые шаблоны доменных частей, `tools/studio/{design,products}/fixtures/startup` содержит фикстуры. Это перечисление инфраструктурных областей, в которых нет общего класса Startup. Аналогично корневые Nx/TypeScript манифесты, package manifests, CI/deploy и env-конфигурация определяют сборку, окружение и запуск приложений. Для них разделение проектных значений зависит от их собственного механизма конфигурации.

В `apps/api/specs/scenario/` есть namespaces `singlepagestartup` (framework) и `startup` (project), последний пока содержит README. Это отдельные наборы тестов по принадлежности проекту, их не объединяет наследование классов (`apps/api/specs/scenario/startup/README.md:1-12`, `apps/api/jest.scenario.config.ts:4-7`).

## 7. Конкретные директории плоских UI-композиций модулей

Ниже перечислены 439 каталогов модульной UI-композиции, в которых присутствует `index.ts`, `index.tsx` или `Component.tsx`. Путь каждого пункта начинается с `libs/modules/<module>/frontend/component/src/lib/`. Они входят в 15 модульных пакетов из раздела 4. Здесь перечисляются логические точки входа, а не каждый внутренний interface, ClientComponent или registry variant.

### `agent` (17)

- `admin/`
- `admin-v2/overview/`
- `admin-v2/overview/agent/`
- `admin-v2/overview/agent/admin-v2-card/`
- `admin-v2/overview/agent/admin-v2-form/`
- `admin-v2/overview/agent/admin-v2-table/`
- `admin-v2/overview/widget/`
- `admin-v2/overview/widget/admin-v2-card/`
- `admin-v2/overview/widget/admin-v2-form/`
- `admin-v2/overview/widget/admin-v2-table/`
- `admin-v2/relations/`
- `admin-v2/sidebar-module-item/`
- `admin-v2/sidebar-module-item/agent/`
- `admin-v2/sidebar-module-item/widget/`
- `admin/agent/`
- `admin/widget/`
- `app/`

### `analytic` (17)

- `admin/`
- `admin-v2/overview/`
- `admin-v2/overview/metric/`
- `admin-v2/overview/metric/admin-v2-card/`
- `admin-v2/overview/metric/admin-v2-form/`
- `admin-v2/overview/metric/admin-v2-table/`
- `admin-v2/overview/widget/`
- `admin-v2/overview/widget/admin-v2-card/`
- `admin-v2/overview/widget/admin-v2-form/`
- `admin-v2/overview/widget/admin-v2-table/`
- `admin-v2/relations/`
- `admin-v2/sidebar-module-item/`
- `admin-v2/sidebar-module-item/metric/`
- `admin-v2/sidebar-module-item/widget/`
- `admin/metric/`
- `admin/widget/`
- `app/`

### `billing` (31)

- `admin/`
- `admin-v2/overview/`
- `admin-v2/overview/currency/`
- `admin-v2/overview/currency/admin-v2-card/`
- `admin-v2/overview/currency/admin-v2-form/`
- `admin-v2/overview/currency/admin-v2-table/`
- `admin-v2/overview/invoice/`
- `admin-v2/overview/invoice/admin-v2-card/`
- `admin-v2/overview/invoice/admin-v2-form/`
- `admin-v2/overview/invoice/admin-v2-table/`
- `admin-v2/overview/payment-intent/`
- `admin-v2/overview/payment-intent/admin-v2-card/`
- `admin-v2/overview/payment-intent/admin-v2-form/`
- `admin-v2/overview/payment-intent/admin-v2-table/`
- `admin-v2/overview/widget/`
- `admin-v2/overview/widget/admin-v2-card/`
- `admin-v2/overview/widget/admin-v2-form/`
- `admin-v2/overview/widget/admin-v2-table/`
- `admin-v2/relations/`
- `admin-v2/sidebar-module-item/`
- `admin-v2/sidebar-module-item/currency/`
- `admin-v2/sidebar-module-item/invoice/`
- `admin-v2/sidebar-module-item/payment-intent/`
- `admin-v2/sidebar-module-item/widget/`
- `admin/currency/`
- `admin/invoice/`
- `admin/payment-intent/`
- `admin/transaction/`
- `admin/wallet/`
- `admin/widget/`
- `app/`

### `blog` (24)

- `admin/`
- `admin-v2/overview/`
- `admin-v2/overview/article/`
- `admin-v2/overview/article/admin-v2-card/`
- `admin-v2/overview/article/admin-v2-form/`
- `admin-v2/overview/article/admin-v2-table/`
- `admin-v2/overview/category/`
- `admin-v2/overview/category/admin-v2-card/`
- `admin-v2/overview/category/admin-v2-form/`
- `admin-v2/overview/category/admin-v2-table/`
- `admin-v2/overview/widget/`
- `admin-v2/overview/widget/admin-v2-card/`
- `admin-v2/overview/widget/admin-v2-form/`
- `admin-v2/overview/widget/admin-v2-table/`
- `admin-v2/relations/`
- `admin-v2/sidebar-module-item/`
- `admin-v2/sidebar-module-item/article/`
- `admin-v2/sidebar-module-item/category/`
- `admin-v2/sidebar-module-item/widget/`
- `admin/article/`
- `admin/category/`
- `admin/widget/`
- `app/`
- `provider/`

### `broadcast` (17)

- `admin/`
- `admin-v2/overview/`
- `admin-v2/overview/channel/`
- `admin-v2/overview/channel/admin-v2-card/`
- `admin-v2/overview/channel/admin-v2-form/`
- `admin-v2/overview/channel/admin-v2-table/`
- `admin-v2/overview/message/`
- `admin-v2/overview/message/admin-v2-card/`
- `admin-v2/overview/message/admin-v2-form/`
- `admin-v2/overview/message/admin-v2-table/`
- `admin-v2/relations/`
- `admin-v2/sidebar-module-item/`
- `admin-v2/sidebar-module-item/channel/`
- `admin-v2/sidebar-module-item/message/`
- `admin/channel/`
- `admin/message/`
- `app/`

### `crm` (41)

- `admin/`
- `admin-v2/overview/`
- `admin-v2/overview/form/`
- `admin-v2/overview/form/admin-v2-card/`
- `admin-v2/overview/form/admin-v2-form/`
- `admin-v2/overview/form/admin-v2-table/`
- `admin-v2/overview/input/`
- `admin-v2/overview/input/admin-v2-card/`
- `admin-v2/overview/input/admin-v2-form/`
- `admin-v2/overview/input/admin-v2-table/`
- `admin-v2/overview/option/`
- `admin-v2/overview/option/admin-v2-card/`
- `admin-v2/overview/option/admin-v2-form/`
- `admin-v2/overview/option/admin-v2-table/`
- `admin-v2/overview/request/`
- `admin-v2/overview/request/admin-v2-card/`
- `admin-v2/overview/request/admin-v2-form/`
- `admin-v2/overview/request/admin-v2-table/`
- `admin-v2/overview/step/`
- `admin-v2/overview/step/admin-v2-card/`
- `admin-v2/overview/step/admin-v2-form/`
- `admin-v2/overview/step/admin-v2-table/`
- `admin-v2/overview/widget/`
- `admin-v2/overview/widget/admin-v2-card/`
- `admin-v2/overview/widget/admin-v2-form/`
- `admin-v2/overview/widget/admin-v2-table/`
- `admin-v2/relations/`
- `admin-v2/sidebar-module-item/`
- `admin-v2/sidebar-module-item/form/`
- `admin-v2/sidebar-module-item/input/`
- `admin-v2/sidebar-module-item/option/`
- `admin-v2/sidebar-module-item/request/`
- `admin-v2/sidebar-module-item/step/`
- `admin-v2/sidebar-module-item/widget/`
- `admin/form/`
- `admin/input/`
- `admin/option/`
- `admin/request/`
- `admin/step/`
- `admin/widget/`
- `app/`

### `ecommerce` (47)

- `admin/`
- `admin-v2/overview/`
- `admin-v2/overview/attribute/`
- `admin-v2/overview/attribute-key/`
- `admin-v2/overview/attribute-key/admin-v2-card/`
- `admin-v2/overview/attribute-key/admin-v2-form/`
- `admin-v2/overview/attribute-key/admin-v2-table/`
- `admin-v2/overview/attribute/admin-v2-card/`
- `admin-v2/overview/attribute/admin-v2-form/`
- `admin-v2/overview/attribute/admin-v2-table/`
- `admin-v2/overview/category/`
- `admin-v2/overview/category/admin-v2-card/`
- `admin-v2/overview/category/admin-v2-form/`
- `admin-v2/overview/category/admin-v2-table/`
- `admin-v2/overview/order/`
- `admin-v2/overview/order/admin-v2-card/`
- `admin-v2/overview/order/admin-v2-form/`
- `admin-v2/overview/order/admin-v2-table/`
- `admin-v2/overview/product/`
- `admin-v2/overview/product/admin-v2-card/`
- `admin-v2/overview/product/admin-v2-form/`
- `admin-v2/overview/product/admin-v2-table/`
- `admin-v2/overview/store/`
- `admin-v2/overview/store/admin-v2-card/`
- `admin-v2/overview/store/admin-v2-form/`
- `admin-v2/overview/store/admin-v2-table/`
- `admin-v2/overview/widget/`
- `admin-v2/overview/widget/admin-v2-card/`
- `admin-v2/overview/widget/admin-v2-form/`
- `admin-v2/overview/widget/admin-v2-table/`
- `admin-v2/relations/`
- `admin-v2/sidebar-module-item/`
- `admin-v2/sidebar-module-item/attribute/`
- `admin-v2/sidebar-module-item/attribute-key/`
- `admin-v2/sidebar-module-item/category/`
- `admin-v2/sidebar-module-item/order/`
- `admin-v2/sidebar-module-item/product/`
- `admin-v2/sidebar-module-item/store/`
- `admin-v2/sidebar-module-item/widget/`
- `admin/attribute/`
- `admin/attribute-key/`
- `admin/category/`
- `admin/order/`
- `admin/product/`
- `admin/store/`
- `admin/widget/`
- `app/`

### `file-storage` (17)

- `admin/`
- `admin-v2/overview/`
- `admin-v2/overview/file/`
- `admin-v2/overview/file/admin-v2-card/`
- `admin-v2/overview/file/admin-v2-form/`
- `admin-v2/overview/file/admin-v2-table/`
- `admin-v2/overview/widget/`
- `admin-v2/overview/widget/admin-v2-card/`
- `admin-v2/overview/widget/admin-v2-form/`
- `admin-v2/overview/widget/admin-v2-table/`
- `admin-v2/relations/`
- `admin-v2/sidebar-module-item/`
- `admin-v2/sidebar-module-item/file/`
- `admin-v2/sidebar-module-item/widget/`
- `admin/file/`
- `admin/widget/`
- `app/`

### `host` (28)

- `admin/`
- `admin-v2/overview/`
- `admin-v2/overview/layout/`
- `admin-v2/overview/layout/admin-v2-card/`
- `admin-v2/overview/layout/admin-v2-form/`
- `admin-v2/overview/layout/admin-v2-table/`
- `admin-v2/overview/metadata/`
- `admin-v2/overview/metadata/admin-v2-card/`
- `admin-v2/overview/metadata/admin-v2-form/`
- `admin-v2/overview/metadata/admin-v2-table/`
- `admin-v2/overview/page/`
- `admin-v2/overview/page/admin-v2-card/`
- `admin-v2/overview/page/admin-v2-form/`
- `admin-v2/overview/page/admin-v2-table/`
- `admin-v2/overview/widget/`
- `admin-v2/overview/widget/admin-v2-card/`
- `admin-v2/overview/widget/admin-v2-form/`
- `admin-v2/overview/widget/admin-v2-table/`
- `admin-v2/relations/`
- `admin-v2/sidebar-module-item/`
- `admin-v2/sidebar-module-item/layout/`
- `admin-v2/sidebar-module-item/metadata/`
- `admin-v2/sidebar-module-item/page/`
- `admin-v2/sidebar-module-item/widget/`
- `admin/layout/`
- `admin/metadata/`
- `admin/page/`
- `admin/widget/`

### `knowledge` (10)

- `admin/`
- `admin-v2/overview/`
- `admin-v2/overview/chunk/`
- `admin-v2/overview/search/`
- `admin-v2/overview/source/`
- `admin-v2/relations/`
- `admin-v2/sidebar-module-item/`
- `admin/chunk/`
- `admin/source/`
- `app/`

### `notification` (29)

- `admin/`
- `admin-v2/overview/`
- `admin-v2/overview/notification/`
- `admin-v2/overview/notification/admin-v2-card/`
- `admin-v2/overview/notification/admin-v2-form/`
- `admin-v2/overview/notification/admin-v2-table/`
- `admin-v2/overview/template/`
- `admin-v2/overview/template/admin-v2-card/`
- `admin-v2/overview/template/admin-v2-form/`
- `admin-v2/overview/template/admin-v2-table/`
- `admin-v2/overview/topic/`
- `admin-v2/overview/topic/admin-v2-card/`
- `admin-v2/overview/topic/admin-v2-form/`
- `admin-v2/overview/topic/admin-v2-table/`
- `admin-v2/overview/widget/`
- `admin-v2/overview/widget/admin-v2-card/`
- `admin-v2/overview/widget/admin-v2-form/`
- `admin-v2/overview/widget/admin-v2-table/`
- `admin-v2/relations/`
- `admin-v2/sidebar-module-item/`
- `admin-v2/sidebar-module-item/notification/`
- `admin-v2/sidebar-module-item/template/`
- `admin-v2/sidebar-module-item/topic/`
- `admin-v2/sidebar-module-item/widget/`
- `admin/notification/`
- `admin/template/`
- `admin/topic/`
- `admin/widget/`
- `app/`

### `rbac` (44)

- `admin/`
- `admin-v2/overview/`
- `admin-v2/overview/action/`
- `admin-v2/overview/action/admin-v2-card/`
- `admin-v2/overview/action/admin-v2-form/`
- `admin-v2/overview/action/admin-v2-table/`
- `admin-v2/overview/identity/`
- `admin-v2/overview/identity/admin-v2-card/`
- `admin-v2/overview/identity/admin-v2-form/`
- `admin-v2/overview/identity/admin-v2-table/`
- `admin-v2/overview/permission/`
- `admin-v2/overview/permission/admin-v2-card/`
- `admin-v2/overview/permission/admin-v2-form/`
- `admin-v2/overview/permission/admin-v2-table/`
- `admin-v2/overview/role/`
- `admin-v2/overview/role/admin-v2-card/`
- `admin-v2/overview/role/admin-v2-form/`
- `admin-v2/overview/role/admin-v2-table/`
- `admin-v2/overview/subject/`
- `admin-v2/overview/subject/admin-v2-card/`
- `admin-v2/overview/subject/admin-v2-form/`
- `admin-v2/overview/subject/admin-v2-table/`
- `admin-v2/overview/widget/`
- `admin-v2/overview/widget/admin-v2-card/`
- `admin-v2/overview/widget/admin-v2-form/`
- `admin-v2/overview/widget/admin-v2-table/`
- `admin-v2/relations/`
- `admin-v2/sidebar-module-item/`
- `admin-v2/sidebar-module-item/action/`
- `admin-v2/sidebar-module-item/identity/`
- `admin-v2/sidebar-module-item/permission/`
- `admin-v2/sidebar-module-item/role/`
- `admin-v2/sidebar-module-item/subject/`
- `admin-v2/sidebar-module-item/widget/`
- `admin/action/`
- `admin/execution/`
- `admin/identity/`
- `admin/permission/`
- `admin/role/`
- `admin/subject/`
- `admin/subjects-to-billing-module-transactions/`
- `admin/widget/`
- `app/`
- `provider/`

### `social` (59)

- `admin/`
- `admin-v2/overview/`
- `admin-v2/overview/action/`
- `admin-v2/overview/action/admin-v2-card/`
- `admin-v2/overview/action/admin-v2-form/`
- `admin-v2/overview/action/admin-v2-table/`
- `admin-v2/overview/attribute/`
- `admin-v2/overview/attribute-key/`
- `admin-v2/overview/attribute-key/admin-v2-card/`
- `admin-v2/overview/attribute-key/admin-v2-form/`
- `admin-v2/overview/attribute-key/admin-v2-table/`
- `admin-v2/overview/attribute/admin-v2-card/`
- `admin-v2/overview/attribute/admin-v2-form/`
- `admin-v2/overview/attribute/admin-v2-table/`
- `admin-v2/overview/chat/`
- `admin-v2/overview/chat/admin-v2-card/`
- `admin-v2/overview/chat/admin-v2-form/`
- `admin-v2/overview/chat/admin-v2-table/`
- `admin-v2/overview/message/`
- `admin-v2/overview/message/admin-v2-card/`
- `admin-v2/overview/message/admin-v2-form/`
- `admin-v2/overview/message/admin-v2-table/`
- `admin-v2/overview/profile/`
- `admin-v2/overview/profile/admin-v2-card/`
- `admin-v2/overview/profile/admin-v2-form/`
- `admin-v2/overview/profile/admin-v2-table/`
- `admin-v2/overview/skill/`
- `admin-v2/overview/skill/admin-v2-card/`
- `admin-v2/overview/skill/admin-v2-form/`
- `admin-v2/overview/skill/admin-v2-table/`
- `admin-v2/overview/thread/`
- `admin-v2/overview/thread/admin-v2-card/`
- `admin-v2/overview/thread/admin-v2-form/`
- `admin-v2/overview/thread/admin-v2-table/`
- `admin-v2/overview/widget/`
- `admin-v2/overview/widget/admin-v2-card/`
- `admin-v2/overview/widget/admin-v2-form/`
- `admin-v2/overview/widget/admin-v2-table/`
- `admin-v2/relations/`
- `admin-v2/sidebar-module-item/`
- `admin-v2/sidebar-module-item/action/`
- `admin-v2/sidebar-module-item/attribute/`
- `admin-v2/sidebar-module-item/attribute-key/`
- `admin-v2/sidebar-module-item/chat/`
- `admin-v2/sidebar-module-item/message/`
- `admin-v2/sidebar-module-item/profile/`
- `admin-v2/sidebar-module-item/skill/`
- `admin-v2/sidebar-module-item/thread/`
- `admin-v2/sidebar-module-item/widget/`
- `admin/action/`
- `admin/attribute/`
- `admin/attribute-key/`
- `admin/chat/`
- `admin/message/`
- `admin/profile/`
- `admin/skill/`
- `admin/thread/`
- `admin/widget/`
- `app/`

### `startup` (11)

- `admin/`
- `admin-v2/overview/`
- `admin-v2/overview/widget/`
- `admin-v2/overview/widget/admin-v2-card/`
- `admin-v2/overview/widget/admin-v2-form/`
- `admin-v2/overview/widget/admin-v2-table/`
- `admin-v2/relations/`
- `admin-v2/sidebar-module-item/`
- `admin-v2/sidebar-module-item/widget/`
- `admin/widget/`
- `app/`

### `website-builder` (47)

- `admin/`
- `admin-v2/overview/`
- `admin-v2/overview/button/`
- `admin-v2/overview/button/admin-v2-card/`
- `admin-v2/overview/button/admin-v2-form/`
- `admin-v2/overview/button/admin-v2-table/`
- `admin-v2/overview/buttons-array/`
- `admin-v2/overview/buttons-array/admin-v2-card/`
- `admin-v2/overview/buttons-array/admin-v2-form/`
- `admin-v2/overview/buttons-array/admin-v2-table/`
- `admin-v2/overview/feature/`
- `admin-v2/overview/feature/admin-v2-card/`
- `admin-v2/overview/feature/admin-v2-form/`
- `admin-v2/overview/feature/admin-v2-table/`
- `admin-v2/overview/logotype/`
- `admin-v2/overview/logotype/admin-v2-card/`
- `admin-v2/overview/logotype/admin-v2-form/`
- `admin-v2/overview/logotype/admin-v2-table/`
- `admin-v2/overview/slide/`
- `admin-v2/overview/slide/admin-v2-card/`
- `admin-v2/overview/slide/admin-v2-form/`
- `admin-v2/overview/slide/admin-v2-table/`
- `admin-v2/overview/slider/`
- `admin-v2/overview/slider/admin-v2-card/`
- `admin-v2/overview/slider/admin-v2-form/`
- `admin-v2/overview/slider/admin-v2-table/`
- `admin-v2/overview/widget/`
- `admin-v2/overview/widget/admin-v2-card/`
- `admin-v2/overview/widget/admin-v2-form/`
- `admin-v2/overview/widget/admin-v2-table/`
- `admin-v2/relations/`
- `admin-v2/sidebar-module-item/`
- `admin-v2/sidebar-module-item/button/`
- `admin-v2/sidebar-module-item/buttons-array/`
- `admin-v2/sidebar-module-item/feature/`
- `admin-v2/sidebar-module-item/logotype/`
- `admin-v2/sidebar-module-item/slide/`
- `admin-v2/sidebar-module-item/slider/`
- `admin-v2/sidebar-module-item/widget/`
- `admin/button/`
- `admin/buttons-array/`
- `admin/feature/`
- `admin/logotype/`
- `admin/slide/`
- `admin/slider/`
- `admin/widget/`
- `app/`

## 8. Односторонние именованные маркеры слоёв вне доменных модулей

Для подтверждения охвата по `git ls-files apps libs/shared libs/providers libs/middlewares tools` дополнительно выполнен поиск каждого компонента пути с именем `singlepage`/`startup` и файлов `singlepage`/`startup` с расширениями ts, tsx, md, yaml, css, py и соответствующих templates. Получено 130 групп: 102 содержат оба имени, 22 — только Singlepage, 6 — только Startup. Среди них также есть совпадения имени бизнес-модуля Startup, lifecycle-файлы, каталоги ownership и fixtures. Эти случаи перечислены, чтобы они не смешивались с реальным отсутствием слоёв наследования.

| Каталог | Имеющееся имя | Назначение |
| --- | --- | --- |
| `apps/api/specs` | singlepage | Общие framework tests. |
| `apps/api/specs/scenario` | startup | Отдельный проектный namespace (`singlepagestartup` — имя второго namespace). |
| `apps/studio/modules` | startup | Имя бизнес-модуля Startup. |
| `apps/studio/runtime/assets/images` | singlepage | Ресурсы Singlepage. |
| `apps/studio/workspace/products/singlepage/ai-chat/website/Preview/components/ecommerce/order` | singlepage | Превью, исходник продукта Singlepage. |
| `apps/studio/workspace/products/singlepage/ai-chat/website/Preview/components/file-storage/file` | singlepage | Превью, исходник продукта Singlepage. |
| `apps/studio/workspace/products/singlepage/ai-chat/website/Preview/components/host/layout` | singlepage | Превью, исходник продукта Singlepage. |
| `apps/studio/workspace/products/singlepage/ai-chat/website/Preview/components/host/page` | singlepage | Превью, исходник продукта Singlepage. |
| `apps/studio/workspace/products/singlepage/ai-chat/website/Preview/components/knowledge/source` | singlepage | Превью, исходник продукта Singlepage. |
| `apps/studio/workspace/products/singlepage/ai-chat/website/Preview/components/rbac/identity` | singlepage | Превью, исходник продукта Singlepage. |
| `apps/studio/workspace/products/singlepage/ai-chat/website/Preview/components/rbac/subject` | singlepage | Превью, исходник продукта Singlepage. |
| `apps/studio/workspace/products/singlepage/ai-chat/website/Preview/components/rbac/widget` | singlepage | Превью, исходник продукта Singlepage. |
| `apps/studio/workspace/products/singlepage/ai-chat/website/Preview/components/social/chat` | singlepage | Превью, исходник продукта Singlepage. |
| `apps/studio/workspace/products/singlepage/ai-chat/website/Preview/components/social/message` | singlepage | Превью, исходник продукта Singlepage. |
| `apps/studio/workspace/products/singlepage/ai-chat/website/Preview/components/social/profile` | singlepage | Превью, исходник продукта Singlepage. |
| `apps/studio/workspace/products/singlepage/ai-chat/website/Preview/components/social/skill` | singlepage | Превью, исходник продукта Singlepage. |
| `apps/studio/workspace/products/singlepage/ai-chat/website/Preview/components/social/thread` | singlepage | Превью, исходник продукта Singlepage. |
| `apps/studio/workspace/products/singlepage/ai-chat/website/Preview/components/website-builder/button` | singlepage | Превью, исходник продукта Singlepage. |
| `apps/studio/workspace/products/singlepage/ai-chat/website/Preview/components/website-builder/buttons-array` | singlepage | Превью, исходник продукта Singlepage. |
| `apps/studio/workspace/products/singlepage/ai-chat/website/Preview/components/website-builder/logotype` | singlepage | Превью, исходник продукта Singlepage. |
| `apps/studio/workspace/products/singlepage/ai-chat/website/Preview/components/website-builder/widget` | singlepage | Превью, исходник продукта Singlepage. |
| `apps/telegram/src/lib` | startup | Lifecycle startup.ts. |
| `libs/shared/configuration/src/lib/internationalization` | startup | Startup переопределяет значения, база в index.ts. |
| `libs/shared/frontend/components/src/lib` | singlepage | Singlepage UI primitives. |
| `libs/shared/utils/src/lib/ai-response-text` | singlepage | Публичная утилита Singlepage без Startup. |
| `tools/plugins/sps-generator-plugin/src/coder/root/libs/modules/[module]/models/[model]/sdk/server/files/src/lib/singlepage` | singlepage | Имя файла singlepage.ts.template внутри каталога Singlepage, см. расхождение генератора. |
| `tools/studio/design/fixtures` | startup | Тестовые фикстуры проекта. |
| `tools/studio/products/fixtures` | startup | Тестовые фикстуры проекта. |

### Вложенные части приложений с прямыми точками входа

Перечень непосредственных каталогов/файлов в дополнительных публичных и composition roots приложений. Эти родители не имеют корневой пары слоёв.

| Путь | Непосредственные дочерние элементы кода |
| --- | --- |
| `apps/host/src/components/` | `admin`, `admin-v2`, `cookies-provider`, `revalidation`, `webmcp` |
| `apps/host/src/db/` | `dump.ts`, `index.ts`, `seed.ts` |
| `apps/mcp/lib/` | `auth-context.ts`, `auth.ts`, `content-management`, `guidance.ts`, `http-auth.ts`, `oauth-authentication-page.ts`, `oauth.ts`, `request-body.ts`, `server-card.ts`, `server-info.ts`, `session-store.ts` |
| `apps/openapi/apps/` | `telegram` |
| `apps/openapi/components/` | `responses.yaml` |
| `apps/openapi/third-parties/` | `paths.yaml` |
| `apps/llm/routers/openai/` | `__init__.py`, `audio.py`, `chat.py`, `embeddings.py`, `errors.py`, `models.py` |
| `apps/llm/services/openai/` | `__init__.py`, `postprocess.py`, `whisper.py` |


## 9. Детализация SDK Model variants и Drizzle variant

Уточняющее исследование, см. [раздел 9 основного документа](ISSUE-365.md#9-уточнение-границ-наследования-app-configuration-repository-и-sdk-model). Инвентарь фиксирует исходное состояние и даёт точные пути исключений.

| SDK model список | Количество |
| --- | ---: |
| Список только из строковых литералов | 158 |
| Список с локальными именованными константами | 11 |
| Список со spread и внешними DB-константами | 1 |
| Всего существующих списков | 170 |
| Из них readonly tuple (`as const`) | 87 |
| Из них обычный mutable `string[]` | 83 |
| Без списка variants | 43 |

### 43 SDK Model без `variants`

Все пути в этом разделе имеют префикс `libs/modules/` и суффикс `/sdk/model/src/lib/index.ts`. У этих контрактов нет существующего массива для переноса.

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
- `rbac/models/execution`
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

### 12 SDK Model со списком, использующим константы или spread

При переносе списка в отдельный пакет важно сохранить зависимости от значений и публичные имена констант.

| Сущность от `libs/modules/` | Строка SDK model index.ts | Текущая форма массива |
| --- | ---: | --- |
| `blog/models/article` | 21 | `[ "hidden", "default", privateContentArticleVariant, ]` |
| `blog/relations/articles-to-ecommerce-module-products` | 18 | `["default", "hidden", publicationAccessProductVariant]` |
| `blog/relations/articles-to-file-storage-module-files` | 18 | `[ "default", "private", "hidden", publicationInlineImagePlacementVariant, ]` |
| `ecommerce/relations/orders-to-billing-module-transactions` | 22 | `[ "default", "hidden", bankQuoteConfirmationVariant, ...allocationVariants, ]` |
| `file-storage/models/file` | 34 | `[ "hidden", "default", publicPublicationImageVariant, "generate-template-opengraph-image-default", "generate-template-ecommerce-order-receipt-default", "generate-template-ecommerce-product-attachment-default", "generate-template-social-module-message-attachment-start", defaultSocialModulePersonalAssistantVariant, ]` |
| `rbac/relations/subjects-to-blog-module-articles` | 18 | `[ "default", "hidden", publicationArticleOwnerVariant, ]` |
| `rbac/relations/subjects-to-file-storage-module-files` | 18 | `["owner", publicationFileOwnerVariant]` |
| `social/models/thread` | 19 | `[ "hidden", CLOSED_THREAD_VARIANT, SUPPORT_THREAD_VARIANT, "list-item-sidebar-ai-chat", "download-ai-chat", "id-ai-chat", "default", ]` |
| `social/relations/chats-to-threads` | 18 | `[ "default", "hidden", ORDER_SUPPORT_THREAD_VARIANT, ]` |
| `social/relations/profiles-to-chats` | 18 | `[ "default", "hidden", INVITED_CHAT_MEMBER_VARIANT, ]` |
| `social/relations/profiles-to-ecommerce-module-products` | 18 | `["default", "hidden", publicationProductVariant]` |
| `social/relations/profiles-to-file-storage-module-files` | 19 | `[ "default", "hidden", profileAvatarVariant, profileAvatarHistoryVariant, ]` |

### Физическая колонка variant в 213 таблицах

| Обнаруженный вид | Количество |
| --- | ---: |
| PostgreSQL `text` обычный NOT NULL | 200 |
| PostgreSQL `text` nullable | 1 |
| PostgreSQL `text` с `.$type<...>` | 1 |
| PostgreSQL `text` с Drizzle `enum` option | 3 |
| Всего таблиц с колонкой `variant` | 205 |
| Без колонки `variant` | 8 |

Из 170 SDK export variants 169 соответствуют таблицам с колонкой variant. Последний — Billing Transaction. 36 отношений имеют variant-колонку без такого SDK-массива, у семи оставшихся нет ни поля ни массива. Строки с ограничением `variant` сохраняют значение доменного состояния или отношения, а не только списка отображения.

#### Восемь таблиц без variant

Пути относительно `libs/modules/`, с effective `backend/repository/database/src/lib/schema.ts` и, где есть, `fields/singlepage.ts`.

- `billing/models/transaction`
- `crm/models/funnel`
- `crm/models/stage`
- `crm/models/task`
- `crm/relations/funnels-to-stages`
- `ecommerce/relations/stores-to-crm-module-funnels`
- `ecommerce/relations/stores-to-products-to-crm-module-funnels`
- `rbac/models/execution`

#### Исключения по ограничениям и типам variant

| Сущность | Ограничение | Код (от `libs/modules/`) |
| --- | --- | --- |
| Billing InvoicesToTransactions | Drizzle `text` enum `payment`, `wallet-deposit`, `provider-payment` | `billing/relations/invoices-to-transactions/backend/repository/database/src/lib/schema.ts:12-19` |
| Billing TransactionsToCurrencies | Drizzle `text` enum `denomination` | `billing/relations/transactions-to-currencies/backend/repository/database/src/lib/schema.ts:13-17` |
| CRM FunnelsToTasks | `primary`, `related` как Drizzle enum и физический CHECK | `crm/relations/funnels-to-tasks/backend/repository/database/src/lib/schema.ts:18-21,31-41` |
| CRM TasksToStages | `.$type<TTaskStageState \| "history">` и переходы состояний Service | `crm/relations/tasks-to-stages/backend/repository/database/src/lib/fields/singlepage.ts:31-35`, `backend/app/api/src/lib/service/singlepage/index.ts:82-91,133-151` |
| Ecommerce StoresToProductsToStoresToProducts | CHECK `delivery`, `add-on`, `fulfilled-by` | `ecommerce/relations/stores-to-products-to-stores-to-products/backend/repository/database/src/lib/schema.ts:41-59` |
| RBAC Action | SQL expiry constraint и запрет `operation` в Zod insert | `rbac/models/action/backend/repository/database/src/lib/schema.ts:7,11-19`, `backend/repository/database/src/lib/index.ts:6-17` |
| RBAC SubjectsToIdentities | CHECK provider prefix и обязательные поля | `rbac/relations/subjects-to-identities/backend/repository/database/src/lib/constraints/singlepage.ts:18-31` |
| Social ProfilesToMessages | CHECK согласованности `is_read = (variant = 'read')` | `social/relations/profiles-to-messages/backend/repository/database/src/lib/schema.ts:28-38` |
| FileStorage Widget | nullable variant | `file-storage/models/widget/backend/repository/database/src/lib/fields/singlepage.ts:5` |

Изменение только SDK list не отменяет эти ограничения. Кроме schema существуют специальные API-правила, например `rbac/models/subject/sdk/model/src/lib/ecommerce-catalog.ts:343-347`, `rbac/models/subject/backend/app/api/src/lib/controller/singlepage/social-module/chat/find-by-id/thread/create.ts:93` (оба пути от `libs/modules/`).

Пример, где сохранение старого public типа имеет значение: `libs/modules/rbac/models/widget/frontend/component/src/lib/singlepage/subject/me/ecommerce-module/store/settings/StoreSettingsForm.tsx:3-6,121-123` импортирует обычный `string[]` store variants и проверяет `.includes(store.variant)`, добавляя текущий сохранённый ключ в select, если его нет в списке. Перевод этого массива без иной адаптации в literal tuple может сузить тип аргумента `includes`.
