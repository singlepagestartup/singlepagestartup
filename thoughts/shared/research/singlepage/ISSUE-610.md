---
date: 2026-12-29T21:47:33+03:00
researcher: flakecode
git_commit: 7cc740896c6e49bd2e5788fe33ef9632257231f4
branch: issue-610-billing-entries
repository: singlepagestartup
topic: "Billing. Плановые транзакции и учёт внешних фактов без движения средств"
tags: [research, codebase, billing, transaction, rbac]
status: complete
last_updated: 2026-12-29
last_updated_by: flakecode
---

# Research: планы и внешние факты в Billing

**Date**: 2026-12-29T21:47:33+03:00
**Researcher**: flakecode
**Git Commit**: `7cc740896c6e49bd2e5788fe33ef9632257231f4`
**Branch**: `issue-610-billing-entries`
**Repository**: singlepagestartup

## Research Question

[В задаче №610](../../tickets/singlepage/ISSUE-610.md) расход 100 USD запланирован на 10 декабря. В выписке за 12 декабря он составил 60 USD. Какие данные и операции сегодня определяют остаток, историю и доступ к платежу? Что произойдёт при чтении соседних записей?

## Summary

PostgreSQL принимает резервы и проведённые операции. Состояний плана и отдельного календарного дня у транзакции нет. Проведение перевода меняет остатки и создаёт платёжные документы. Права на историю зависят от связи с кошельком, а квитанция и полный граф транзакции имеют отдельные маршруты. Полный граф включает связи обоих направлений без отбора по варианту. Это касается и графа, который возвращает кошелёк.

## Detailed Findings

В ссылках ниже `T` означает `libs/modules/billing/models/transaction`, `S` — `libs/modules/rbac/models/subject`, `A` — `backend/app/api/src/lib`, `D` — `backend/repository/database/src/lib`. Пути отсчитаны от корня репозитория.

### Данные и ограничения

- `T/D/fields/singlepage.ts:4–47` хранит момент создания и обновления с часовым поясом, назначение, сумму `numeric(44,18)`, аванс, платёжный ключ и поля провайдера. `T/D/schema.ts:14–41` допускает `reserve` в состояниях `held`, `released` и `settled`. Для `transfer`, `allocation`, `movement`, `charge`, `payment` и `payment-application` допустимо только `posted`. Нулевая сумма разрешена для `charge` и `payment`. При заданном `operationType` обязательны `transfer` и ключ.
- В `libs/modules/billing/relations/transactions-to-transactions/D/fields/singlepage.ts:4–24` источник и цель ссылаются на Transaction. Удаление источника каскадное, удаление цели ограничено. В таблице `sps_bg_transaction_settlement` есть текстовый вариант и порядок, суммы распределения нет. SDK перечисляет семь вариантов в `sdk/model/src/lib/variants/singlepage.ts:1–9`. Среди них нет `fulfilment` и `origin`.
- `libs/modules/billing/relations/transactions-to-currencies/D/{fields/singlepage.ts:5–25,schema.ts:8–19}` связывает транзакцию с валютой. Точность может отсутствовать, заданное значение ограничено диапазоном 0–18. Число связей проверяет сборщик квитанции в `T/A/service/singlepage/wallet-receipt.ts:156–162,214–219`. Направление движения определяется через роли в `transactions-to-wallets`, включая отправителя и получателя.
- `libs/modules/rbac/relations/subjects-to-billing-module-transactions/D/fields/singlepage.ts:69–89` уже связывает Subject и Transaction. Вариант `initiator` фиксирует подтверждавшего платёж. У старых платежей этой связи может не быть. Для `work` здесь же хранятся служебные данные. Описание и чтение участников находятся в `README.md:3–9`, `A/service/singlepage/index.ts:50–97` и `A/controller/singlepage/index.ts:22–40` этой связи. Роли владельца личного плана в этом контракте нет.

### Проведение, повторы и распределение

`T/A/repository.ts:13–24` открывает общую транзакцию и берёт транзакционную блокировку по отправителю, типу операции и ключу. `T/A/service/singlepage/wallet-posting/index.ts:204–299` сопоставляет повтор с условиями сохранённой операции, проверяет денежную точность и доступные средства под блокировками. При совпадении возвращает прежнюю квитанцию. В `T/A/service/singlepage/wallet-reads.ts:60–112` архивная проводка сохраняет свой ключ.

В `T/A/service/singlepage/index.ts:267–312,366–401` метод `insertDenominated` записывает транзакцию и валюту атомарно. У `createFinancialRecord` ветви `transfer` и `charge` вызывают `attachWallet`. Вызовы `creditExternal` и `postWalletOperation` также включают оформление счёта. Путь сверки провайдера проходит через `libs/modules/billing/models/payment-intent/A/service/singlepage/provider-payments.ts:24–39,119–160,242–278,309–341`. Поиск по подтверждению ограничен платёжными видами, а поиск по ID платежа счёта использует реквизиты провайдера. Зачисления по счёту суммируются по связям `wallet-deposit` в `libs/modules/billing/relations/invoices-to-transactions/A/service/singlepage/index.ts:36–61`.

Частичное распределение платежа по заказам уже есть в `libs/modules/ecommerce/relations/orders-to-billing-module-transactions/A/{repository.ts:26–36,service/singlepage/index.ts:499–598}`. Под блокировкой квитанции сервис проверяет валюту, принадлежность строки заказу, повтор назначения и сумму ранее распределённых частей. Для части он создаёт `allocation/posted` и связывает её с платежом. Размер части хранит сама транзакция. Понятия остатка плана и завершения с отклонением здесь нет.

### Кто видит платёж

| Действие                        | Маршрут и проверка                                                                                                                                                                                                        | Что возвращается                                                             |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| История личного кошелька        | `GET /api/rbac/subjects/:id/billing-module/wallets/:walletId/history`. Разрешение роли `user`, совпадение Subject с сессией, действующая связь с личным кошельком                                                         | Страница операций, для одного ID поддерживается фильтр `transactionId`       |
| Расчёт и подтверждение перевода | На том же кошельке `POST …/transfers/quote` и `POST …/transfers/confirm` имеют разные Permission роли `user`. При подтверждении повторно проверяются условия и полномочия под блокировками                                | Предложение и результат подтверждения с ID квитанции                         |
| История и перевод магазина      | После `:id` путь содержит `/ecommerce-module/stores/:storeId`. У этих шаблонов в локальной БД нет связей с ролями. Маршруты дополнительно проверяют сессию, действующую связь владельца с магазином и назначение кошелька | История ограничена доступными валютами. Отзыв назначения меняет доступ       |
| Квитанция                       | `GET /api/billing/transactions/receipts/:uuid`. Глобальная проверка HTTP Permission, проверка UUID и поиск по ID                                                                                                          | Платёжная проекция. Проверки владения кошельком внутри этого обработчика нет |
| Полный граф                     | `GET /api/billing/transactions/populate`, `GET /api/billing/transactions/populate/:uuid`, `GET /api/billing/wallets/populate/:uuid`                                                                                       | Строки, смежные транзакции, связи, валюты и ID кошельков                     |

Глобальная проверка в `apps/api/app.ts:123–146` и `libs/middlewares/src/lib/is-authorized/index.ts:51–99` работает с методом и путём. `S/A/service/singlepage/is-authorized/index.ts:77–98,121–155,210–237` проверяет назначенные роли, отдельное корневое разрешение и разрешения без ролей. В `libs/modules/rbac/models/permission/A/service/singlepage/index.ts:159–186,274–302` после точного пути возможен поиск шаблона. В локальной БД нет активных отдельных Permission на пути с префиксом `/api/billing/transactions` и на `/api/rbac/subjects-to-billing-module-transactions`. Корневое `*/*` связано с `admin`. Секрет оператора проверяется отдельно в `S/A/controller/singlepage/authentication/is-authorized/index.ts:20–35`.

Клиент вызывает методы Subject `billingModuleWalletFindByIdHistory` и `billingModuleWalletFindByIdTransferConfirm` в `libs/modules/rbac/models/widget/frontend/component/src/lib/singlepage/subject/me/billing-module/wallet/accounts/{WalletHistory.tsx:165–188,WalletTransferReview.tsx:62–82}`. Методы находятся в `S/sdk/{client,server}/src/lib/singlepage/billing-module/wallet/id/{history.ts,transfer/confirm.ts}`. Клиент передаёт публичный адрес API и авторизацию, серверный транспорт отключает кэш запроса. См. `S/sdk/client/src/lib/singlepage/wallet-accounts/index.ts:15–25,79–105,127–147` и серверный `wallet-accounts/index.ts:10–41`.

В `S/A/controller/singlepage/index.ts:398–422,1078–1085,1131–1148,1205–1212,1273–1281` у действий разные обработчики и проверки. Вход и ресурс проверяют `S/backend/app/middlewares/src/lib/{request-signed-in-subject/index.ts:13–40,request-wallet-resource/index.ts:11–32}`. Контроллер подключает обработчики из Startup, сервис выдаёт отдельные операции через `S/A/service/singlepage/index.ts:1678–1706`. Права на личный и расчётный кошелёк определяются в `S/A/service/singlepage/billing/accounts/access/{personal-wallet.ts:7–44,store-owner.ts:7–34,store-wallet.ts:35–85}`. При подтверждении `billing/accounts/orders/confirm.ts:6–68` проверяет источник и записывает инициатора.

### Отбор записей и доступ к соседям

- `S/A/service/singlepage/billing/accounts/history.ts:6–22` повторно проверяет доступ в снимке данных. `T/A/service/singlepage/wallet-reads.ts:113–227` проверяет участие кошелька и валюту в основной выборке и для курсора до `LIMIT`. Учитываются прямые роли и движения по связям `movement` и `charge-movement`. Корневая выборка исключает `movement` и `charge`. В `T/A/service/singlepage/index.ts:451–499` дополнительная строка определяет следующий курсор.
- Для баланса `T/A/service/singlepage/wallet-posting/index.ts:76–83` вычитает удержания из суммы на кошельке. `wallet-reads.ts:230–291` выбирает `held`, а `index.ts:554–565` разделяет сумму отправителя и аванс. История Subject получает инициатора после отбора платежей в `S/A/service/singlepage/billing/accounts/overview/history.ts:13–41,157–249`.
- В `T/A/service/singlepage/index.ts:152–168` поиск квитанции по ID не ограничивает вид корня. В `wallet-receipt.ts:33–85,411–470` загрузка соседей ограничена платёжными вариантами, а проекция включает оставшиеся поля корня через `...fields`. Модель и оба SDK находятся в `T/sdk/model/src/lib/index.ts:60–93` и `T/sdk/{client,server}/src/lib/singlepage/index.ts`.
- В `T/A/service/singlepage/index.ts:170–264,481–490` метод `populateRows` читает входящие и исходящие связи всех вариантов. Он добавляет оба ID и строки соседей без отдельной проверки права на каждого соседа. Тот же метод вызывается из `libs/modules/billing/models/wallet/A/service/singlepage/index.ts:41–62`. Если просто добавить связь платежа с планом, она попадёт в этот обход. Это вывод по коду, в текущей базе планов нет.
- Ответы квитанций и графа имеют `private, no-store` в `T/A/controller/singlepage/index.ts:30–79`. Правила `libs/modules/rbac/models/permission/A/service/singlepage/http-cache-exclude-routes/index.ts:26–29` исключают кошельки, транзакции и ряд финансовых связей из общего HTTP-кэша.
- У прямой связи `transactions-to-transactions` стандартный REST-контроллер. `libs/shared/backend/api/src/lib/repository/database/index.ts:395–455,476–491,516–526` применяет условия видимости до пагинации и подсчёта. Когда не требуется чтение полной записи, точный фильтр по UUID конца связи может вернуть метаданные связи без отдельного доступа к её деталям. Путь `/participants` у связи Subject с транзакцией отдельно включает обязательную проверку строк через `withRecordReadScope`.

### CRUD и MCP

`T/A/service/singlepage/index.ts:109–115` и `libs/modules/billing/relations/transactions-to-transactions/A/service/singlepage/index.ts:8–18` запрещают удаление и восстановление финансовых записей. Эти проверки жизненного цикла не выполняют проведение при создании или исправлении через CRUD. Оба владельца отключают выгрузку и загрузку собственных финансовых записей в `A/configuration.ts:12–30`.

MCP регистрирует общие `model-record-create` и `relation-record-create` в `apps/mcp/content-management/singlepage/index.ts:52–63`. Обработчики передают авторизацию вызывающего. `apps/mcp/lib/content-management/registry.ts:109–130,409` находит публичные SDK. В `operations.ts:891–924` предварительная проверка возвращает разобранные данные, а запись вызывает `descriptor.api.create`. Предварительный ответ не подтверждает, что сервер примет команду.

### Локальная база до изменений

29 декабря 2026 года выполнены только запросы чтения в PostgreSQL 17.10, часовой пояс сеанса UTC. Данные не сбрасывались. Последние версии миграций по времени совпадают с журналами в `main` для Transaction (`0014_peaceful_zodiak`) и её связи с Transaction (`0003_funny_ezekiel`).

| Наблюдение                          | Результат                                                                                                                   |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Транзакции                          | 641, из них 445 проведены, 195 резервов рассчитаны, 1 освобождён. Открытых удержаний нет                                    |
| Проведённые операции                | 242 перевода, 165 комиссий, 30 платежей, 8 движений                                                                         |
| Одинаковые дата UTC, валюта и сумма | 68 переводов в 19 группах с несколькими ID. Совпадение этих трёх значений не определяет один платёж                         |
| Валюта                              | У каждой транзакции одна активная `denomination`. У 394 из 641 связей `precision` равна `NULL`, в том числе у 199 переводов |
| Связи транзакций                    | 199 `settlement`, 10 `request-hold`, 8 `movement`                                                                           |
| Остатки и участники                 | 37 кошельков, 50 записей баланса в трёх валютах. Из 242 переводов только у 20 есть `initiator`                              |

Наблюдения относятся к исходным строкам локальной базы. Миграция, сравнение ответов SDK и регрессионные прогоны на этом этапе не выполнялись.

## Code References

Существующие проверки описывают разные наблюдаемые результаты. Ниже приведён их охват по исходному коду.

- `T/A/service/singlepage/wallet-posting/integration.spec.ts:306–317,423–435,589–616,860–870,1004–1044` проверяет откат, конкурирующие списания, разную точность, повтор и платёжные документы.
- `libs/modules/ecommerce/relations/stores-to-products/A/service/singlepage/bank/integration.spec.ts:1636–1691,1785–1806` проверяет распределение 6 и 4, превышение суммы, другую валюту и конкурентный повтор.
- `apps/api/specs/integration/admin-crud.integration.spec.ts:199–237,245–313,315–339` сравнивает обычное и расширенное чтение, проверяет отказ, выдачу и отзыв разрешения, скрытые поля связи с Subject.
- `apps/api/specs/scenario/singlepagestartup/issue-609/store-wallets/scenario.spec.ts:254–265,496–535,592–632` проверяет повтор платежа, историю после смены владельца, отдельную квитанцию и пагинацию.

## Architecture Documentation

[Порядок модулей](../../../../.agents/contracts/engineering/module-dependencies.md) разрешает RBAC обращаться к Billing. Связи с Subject принадлежат RBAC. [Контракт бэкенда](../../../../.agents/contracts/engineering/backend-code-style.md#one-action-one-route-one-permission) разделяет пользовательские действия по маршрутам и разрешениям. [Контракт тестирования](../../../../.agents/contracts/engineering/testing.md#subject-action-permissions) различает запрет самого маршрута и отказ в доступе к чужой записи.

## Historical Context (from thoughts/)

[№608](../../tickets/singlepage/ISSUE-608.md) касается реального списания при недостаточном остатке. В №610 подтверждение выписки не меняет кошелёк. [Изменение №609](https://github.com/singlepagestartup/singlepagestartup/commit/e462ede6bee8c8bb5ba7e70c68a914a7e7eb294e) перенесло отбор истории из указанного в тикете репозитория в сервис. [Изменение №365](https://github.com/singlepagestartup/singlepagestartup/commit/a86a47be320dd3831aae1606398c5d2b8a3a40cd) отделяет хранимую запись, расширенное чтение и расчёты.

## Related Research

В активном слое нет отдельного исследования по журналу Billing. [Описание Transaction](../../../../libs/modules/billing/models/transaction/README.md) и [описание связи с Subject](../../../../libs/modules/rbac/relations/subjects-to-billing-module-transactions/README.md) фиксируют действующие контракты.

## Open Questions

Тикет допускает отказ при несовпадении валют или расчёт по подтверждённому курсу с указанием источника. Текущий код не определяет политику для планов. Также не задано, какой календарный день использовать у старого `posted`, если известен только момент создания. В примере для внешнего факта дата указана явно.
