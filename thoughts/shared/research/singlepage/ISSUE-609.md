---
date: 2026-12-27T17:27:07Z
researcher: flakecode
git_commit: a14326272c6e91e53a1946c829067ce8fa567db3
branch: codex/issue-609
repository: singlepagestartup
topic: "Доступ владельцев магазина к расчётным кошелькам"
tags: [research, codebase, rbac, billing, ecommerce, wallet]
status: complete
last_updated: 2026-12-27
last_updated_by: flakecode
---

# Research: #609. Как владельцы магазина получают доступ к его счетам

**Date**: 2026-12-27

**Researcher**: flakecode

**Git Commit**: `a14326272c6e91e53a1946c829067ce8fa567db3`

**Branch**: `codex/issue-609`

**Repository**: singlepagestartup

## Research Question

Почему два владельца одного магазина видят один и тот же расчётный счёт, но выполнить действие может только его создатель? Что меняется при удалении и добавлении связи `subjects-to-ecommerce-module-stores` с `variant="owner"`?

## Summary

Для списка счетов RBAC проверяет принадлежность магазина. Для истории, настройки валют и перевода с того же счёта он проверяет прямую связь пользователя с кошельком. При создании счёта выручки такая связь автоматически появляется только у инициатора. Вторая проверка сохраняет его доступ и после удаления из владельцев магазина.

### Воспроизведение на подключённой базе разработки

Два пользователя владеют одним магазином. Первый создаёт счёт выручки, второй повторяет команду и получает тот же ID назначения. У третьего пользователя сначала нет связи с магазином. Все три Subject созданы для прогона и прошли проверку сессии. Другие роли им не назначались.

| Состояние                           | Список и остаток магазина | История по ID счёта  | Подготовка перевода               |
| ----------------------------------- | ------------------------- | -------------------- | --------------------------------- |
| Создатель владеет магазином         | Доступны                  | Доступна             | Перешёл к проверке банка          |
| Второй владелец                     | Доступны                  | Отказ                | Отказ в доступе к счёту           |
| Посторонний                         | Отказ                     | Отказ                | Отказ                             |
| Создателя исключили, второй остался | Создателю отказано        | У создателя доступна | Создатель прошёл к проверке банка |
| Владельцев нет                      | Обоим отказано            | У создателя доступна | Создатель прошёл к проверке банка |
| Третьего назначили владельцем       | Ему доступны              | Ему отказано         | Ему отказано                      |

**Изменение данных подтверждено повторным чтением.** Когда владельцев магазина не осталось, создатель сменил валютный режим с `single` на `multi` командой `policy`. После назначения нового владельца та же команда от него получила `This wallet is unavailable to the subject`.

Два прогона через `walletAccounts.execute` использовали реальные сервисы RBAC, Ecommerce и Billing внутри откатываемых транзакций. После отката проверены 18 и 19 тестовых записей соответственно, ни одна не осталась. Банк не был подключён, поэтому `quote` останавливался до создания предложения даже у создателя. Списание не выполнялось. Проверка не проходила через HTTP и интерфейс.

## Detailed Findings

Сокращения в ссылках на код соответствуют каталогам репозитория.

| Обозначение | Каталог                                                                                       |
| ----------- | --------------------------------------------------------------------------------------------- |
| `W`         | `libs/modules/rbac/relations/subjects-to-billing-module-wallets`                              |
| `S`         | `libs/modules/rbac/models/subject`                                                            |
| `A`         | `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage`                 |
| `R`         | `libs/modules/rbac/relations/subjects-to-billing-module-transactions/backend/app/api/src/lib` |
| `T`         | `libs/modules/billing/models/transaction/backend/app/api/src/lib`                             |
| `E`         | `libs/modules/ecommerce`                                                                      |

### Исходные данные и срок действия связи

В `W/backend/repository/database/src/lib/fields/singlepage.ts:5-21` у привязки есть собственный ID, два конечных ID, название, вариант, признак выплаты `workPayout` и время удаления. Ограничение на `wallet_id` действует и после мягкого удаления. Индекс `sps_rc_default_wallet_owner` ограничивает только активные строки `default` одного Subject (`schema.ts:7-18` в том же каталоге). SDK перечисляет `default`, `hidden` и `secondary` в `W/sdk/model/src/lib/variants/singlepage.ts:1`. При выборе по кошельку вариант не участвует.

- В репозитории связи `accessible` возвращает активные строки Subject, `forWallet` берёт одну строку по кошельку, а `defaultWallet` ищет активный `default` по Subject. `ensureDefaultWallet` вызывает функцию PostgreSQL. Она блокирует создание по Subject и ищет `default` без условия по `deleted_at`. При наличии архивной строки результаты двух способов чтения могут различаться. См. `W/backend/app/api/src/lib/repository.ts:17-40,72-97` и `W/backend/repository/database/src/lib/install-default-wallet.ts:5-23`.
- Единственный вызов `withOwnershipLock` — в `W/backend/app/api/src/lib/service/singlepage/index.ts:25-35`. При PATCH сервис блокирует активную строку по её ID и проверяет неизменность обоих концов связи. При удалении и уничтожении он запрещает убрать связь, если кошелёк участвовал в проводках. Эта проверка не различает роли участников (`index.ts:8-18`, `W/backend/app/api/src/lib/repository.ts:42-71`).
- При восстановлении общий репозиторий проверяет ID, точную версию `deletedAt` и активность обоих концов связи. Конфликт уникальности возвращает ошибку. См. `libs/shared/backend/api/src/lib/repository/database/index.ts:730-809,889-909`. Сервис связи исключает восстановление из проверки наличия проводок.
- При мягком удалении и восстановлении Subject сервис отзывает прежние токены. `authenticationMe` ищет доступного Subject с привязкой к Identity. В схеме Subject нет отдельного флага отключения. Прямой вызов `activeRecord` проверяет отметку удаления переданной таблицы. В `forWallet` это таблица связи. См. `A/index.ts:487-494`, `A/authentication/me/index.ts:12-28`, `S/backend/repository/database/src/lib/fields/singlepage.ts:5-38`, `libs/shared/backend/api/src/lib/repository/database/visibility.ts:128-136`.

**Срез на 27 декабря.** В подключённой базе разработки транзакция `READ ONLY` показала 4 связи `default` и 4 `secondary`. Архивных связей нет, у одного Subject несколько счетов, одна связь отмечена для выплат. Один активный Wallet не имеет активной связи. Назначение этого кошелька по выборке не установлено. Проверка индексов и тела SQL-функции подтвердила описанные условия. Это локальные данные, состав других установок неизвестен.

Базовая версия — `main` на указанном коммите. В `W/backend/repository/database/src/lib/migrations/` действуют миграции `0000`–`0005_talented_proteus`. Миграция `0003` добавила `work_payout`, `0004` установила `ON DELETE RESTRICT` для Subject, `0005` добавила `deleted_at` и обновила индекс основного кошелька. В локальном журнале семь записей. Дополнительная запись соответствует `0005_tough_mole_man` из `dc65e7c87f`. [Коммит ce05084](https://github.com/singlepagestartup/singlepagestartup/commit/ce05084cf5df50f90c422bdea8d8f4ea847d55b0) заменил этот файл. У связи выключены dump и seed (`W/backend/app/api/src/lib/configuration.ts:18-30`). Цели генерации и миграции, включая установку функции, описаны в `libs/modules/rbac/project.json:964-995`.

### Где проверяется доступ

| Путь                                                        | Что проверяет код                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET и POST `/api/rbac/subjects/:id/billing-module/accounts` | Обработчик принимает Bearer, проверяет ID и схему команды, ставит `private, no-store`. `principal` требует совпадения ID с Subject токена и подтверждённого входа. Для конкретного счёта `wallet` сверяет `subjectId` выбранной строки с этим же ID. См. `S/backend/app/api/src/lib/controller/singlepage/billing-module/accounts/index.ts:14-34`, `A/billing/accounts/access/index.ts:16-40`.                                                                                                                       |
| Прямой CRUD связи                                           | Оба SDK используют фабрику на `/api/rbac/subjects-to-billing-module-wallets`. Контроллер наследует стандартные операции, включая массовые записи, поиск с созданием и корзину. Эти обработчики идут в сервис связи без вызова `WalletAccess`. См. `W/sdk/model/src/lib/index.ts:14-17`, `W/backend/app/api/src/lib/controller/singlepage/index.ts:5-7`, `libs/shared/backend/api/src/lib/controllers/rest/index.ts:39-85,178-183`.                                                                                   |
| Billing и связанные записи                                  | Выписка, полный граф кошелька, квитанция, граф транзакции и участники имеют собственные маршруты. В граф входят связи и поля провайдера. `orderPayments` отдельно проверяет покупателя либо продавца заказа. См. `libs/modules/billing/models/wallet/README.md:18-42`, `libs/modules/billing/models/transaction/README.md:29-35`, `R/service/singlepage/index.ts:35-54`, `A/billing/accounts/orders/index.ts:359-413`.                                                                                               |
| MCP                                                         | Реестр обнаруживает связь через SDK. Локальный клиент с `InMemoryTransport` получил `relation-schema` с двумя обязательными ID и восемью операциями. `relation-record-update` с тестовым контекстом и `dryRun: true` вернул предварительные данные без HTTP-записи. При записи обработчик передаёт авторизацию в серверный SDK. См. `apps/mcp/content-management/singlepage/index.ts:48-69`, `apps/mcp/lib/content-management/registry.ts:109-132,160-181`, `apps/mcp/lib/content-management/operations.ts:926-963`. |

В снимках репозитория и в подключённой базе роль `user` связана с GET и POST `accounts`. Отдельных разрешений на прямые маршруты Wallet и Transaction в этих данных нет. У `admin` есть `HTTP * *`. При отсутствии разрешения для маршрута действует корневой доступ. Отдельно глобальную проверку проходит действующий операторский секрет. Для `accounts` сохраняется требование Bearer. Разрешение без ролей по умолчанию открывает маршрут всем. См. `apps/api/app.ts:125-136`, `S/backend/app/api/src/lib/controller/singlepage/authentication/is-authorized/index.ts:19-35`, `A/is-authorized/index.ts:210-239`.

### Проверка маршрута и команды по отдельности

Клиентский `walletRead` и `walletCommand` передают команду через серверный SDK. Для всех 18 вариантов схемы он отправляет POST на `/api/rbac/subjects/:id/billing-module/accounts`. Общая middleware передаёт в RBAC метод и путь. Поля тела запроса в решении не участвуют. Шаблон `[rbac.subjects.id]` совпадает с сегментом пути. Совпадение ID с сессией проверяет позднее `WalletAccess.principal`. У обоих методов `accounts` список маршрутных middleware пуст. См. `libs/middlewares/src/lib/is-authorized/index.ts:49-96`, `S/backend/app/api/src/lib/controller/singlepage/index.ts:401-406`, `S/sdk/model/src/lib/wallet-accounts.ts:41-158` и `S/sdk/model/src/lib/paths.yaml:2759-2836`.

В отдельном прогоне Hono в одном процессе использованы штатные `IsAuthorizedMiddleware`, контроллеры Subject, Wallet и Transaction, активные разрешения подключённой базы и временные пользователи с ролью `user`. Проверялись HTTP-запросы к этим обработчикам без запуска внешнего сервера и браузера.

| Запрос                                                                 | Решение общей проверки | Ответ маршрута                         |
| ---------------------------------------------------------------------- | ---------------------- | -------------------------------------- |
| Оба владельца запрашивают `storeAccounts`                              | 200                    | 200 у обоих                            |
| Создатель запрашивает `history` или меняет `policy`                    | 200                    | 200, режим `multi` подтверждён чтением |
| Второй владелец выполняет те же действия                               | 200                    | 403 у обеих команд                     |
| Посторонний с ролью `user` запрашивает `storeAccounts`                 | 200                    | 403                                    |
| Создатель читает Wallet по ID, выписку или список Transaction напрямую | 403                    | 403 во всех трёх случаях               |
| Гость запрашивает `storeAccounts`                                      | 403                    | 403                                    |

После отката проверены 19 тестовых записей, ни одна не осталась. Прямые обращения к Billing из кабинета для этих действий при просмотре кода не обнаружены. В Admin V2 есть прямые методы SDK для выписки и квитанции. MCP передаёт полномочия вызывающего. Проверка не охватывает сторонних клиентов вне репозитория.

GET обзора в `A/billing/accounts/overview/index.ts:261-338` включает `receipts`. В `libs/modules/rbac/models/widget/frontend/component/src/lib/singlepage/subject/me/billing-module/wallet/accounts/ClientComponent.tsx:123-159` эти данные используются при показе истории и деталей операции. Изменение доступа к одной команде `history` само по себе не меняет состав обзора.

Маршруты товаров уже содержат ID магазина и товара, а изменение ветки чата использует три отдельные проверки. См. `S/backend/app/api/src/lib/controller/singlepage/index.ts:513-541,1136-1143` и `S/backend/app/middlewares/src/lib/request-signed-in-subject/index.ts:13-40`. Отдельные задачи по общим командам созданы для [CRM #612](https://github.com/singlepagestartup/singlepagestartup/issues/612) и [каталога #613](https://github.com/singlepagestartup/singlepagestartup/issues/613).

Массовое создание и обновление вызывают `create` и `update` для каждой записи. `findOrCreate` ищет по всем переданным полям и при отсутствии совпадения вызывает `insert` напрямую через сервис. Общая точка записи у него с `create` — `insert`. См. `libs/shared/backend/api/src/lib/controllers/rest/handler/bulk-create/index.ts:31-39`, `libs/shared/backend/api/src/lib/controllers/rest/handler/bulk-update/index.ts:32-46`, `libs/shared/backend/api/src/lib/service/crud/index.ts:233-249` и `libs/shared/backend/api/src/lib/service/crud/actions/find-or-create/index.ts:21-41`.

### Ближайший пример доступа через магазин

При изменении торгового предложения `assertOwner` читает сохранённое предложение, получает его `storeId` и проверяет связь текущего Subject с этим магазином. Для проверки предложения отдельная привязка каждого управляющего к предложению не нужна. У самого товара своя проверка. В `A/ecommerce/catalog/index.ts:493-532` и `A/ecommerce/catalog/unit.spec.ts:253-283` видна разница между владельцами магазина и посторонним пользователем.

В CRM проверка по `owner` отделена от `crm-manager`, `crm-manager-finance`, `crm-worker` и `crm-agent`. Управление задачами, доступ к затратам, управление сотрудниками и показ счетов проверяются отдельно. См. `A/crm/workspace/index.ts:241-261` и `A/crm/workspace/employees/index.ts:36-55,117-162`.

### Кто управляет магазином и его счетами

Для списка назначений магазина RBAC проверяет активную связь Subject ↔ Store с `variant="owner"`. Таких пользователей может быть несколько. Глобальный `admin` также может вызвать `storeWallets`. Для `storeAccounts` и создания счёта выручки требуется связь с магазином. Роли CRM её не заменяют. См. `A/billing/accounts/access/index.ts:80-97`, `A/index.ts:884-905` и `A/billing/accounts/access/unit.spec.ts:4-32`.

При создании магазина каталог записывает связь с инициатором. Изменить связь можно через каталог и стандартный сервис. При удалении пользователя из владельцев его строка `subject_wallet` остаётся. См. `A/ecommerce/catalog/index.ts:689-709,929-949,1018-1037,1686-1705` и `libs/modules/rbac/relations/subjects-to-ecommerce-module-stores/backend/app/api/src/lib/service/singlepage/index.ts:10-20,135-177`.

`createStoreRevenueAccount` возвращает ID текущего назначения или создаёт счёт, строку `secondary` для инициатора и назначение `revenue`. Назначение `servicing` указывает банк клиента. Остальные назначения определяют расчётные счета магазина по функции и валюте. Смена счёта закрывает старый период через `endsAt`. Один счёт может участвовать в нескольких назначениях или обслуживать выручку нескольких магазинов. См. `A/billing/accounts/index.ts:34-94,170-221`, `A/billing/accounts/overview/index.ts:104-139` и `E/relations/stores-to-billing-module-wallets/backend/app/api/src/lib/service/singlepage/index.ts:81-115,154-225`.

В подключённой базе у двух магазинов по одной активной связи `owner`. Найдены семь активных связей `servicing`, две `revenue`, одна `work-funding` и две `bank-settlement` на один кошелёк. Три кошелька одновременно имеют расчётное назначение и связь с обслуживающим банком. Расчётных счетов сразу двух магазинов в этой выборке нет. У обеих связей `bank-settlement` один кошелёк без прямой привязки к Subject, а у этого магазина нет активной связи `owner`. У двух `revenue` и одного `work-funding` есть личные строки `secondary` текущих владельцев. Проверка выполнена в транзакции только для чтения.

### Различия между командами

| Команда                                 | Где принимается решение                                                                                                                                                                                                                                                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `storeAccounts`, `storeWallets`         | Первая возвращает назначения кроме `servicing`. Вторая собирает остатки только для `revenue` и `work-funding`, группируя по кошельку и валюте. Название берётся из личной строки при её наличии. См. `A/billing/accounts/overview/index.ts:104-225`.                                                                     |
| `policy`, `history`, `quote`, `confirm` | Вызов `wallet` сверяет сессию с `forWallet`. Проверка магазина при выплате или пополнении добавляется к проверке источника. Для получателя при подготовке нужна хотя бы одна прямая запись. См. `A/billing/accounts/index.ts:157-169,223-230,262-337`.                                                                   |
| `assign`, `endAssignment`               | При назначении проверяются сам кошелёк и для расчётной связи магазин. При завершении расчётного назначения проверяется магазин. Для обслуживания проверяется кошелёк клиента. См. `A/billing/accounts/index.ts:172-221`.                                                                                                 |
| Пополнение и выплата                    | Пополнение с личного счёта затрагивает магазин на стороне получателя. Для выплаты банк проверяет назначение отправителя и валюту. Получение денег и распоряжение счётом проходят разные проверки. См. `E/relations/stores-to-products/backend/app/api/src/lib/service/singlepage/bank/index.ts:351-369,394-462,674-680`. |

`current` отбирает незавершённые назначения с `endsAt IS NULL`. Будущее значение `startsAt` отдельно не проверяется. В `assign` и `endAssignment` блокировка зависит от назначения и валюты. См. `E/relations/stores-to-billing-module-wallets/backend/app/api/src/lib/service/singlepage/index.ts:81-115,138-214`. Прямые CRUD-маршруты связи унаследованы и не повторяют команду `assign`. Связь между магазином и его владельцем допускает несколько строк по [миграции 0004](../../../../libs/modules/rbac/relations/subjects-to-ecommerce-module-stores/backend/repository/database/src/lib/migrations/0004_slimy_excalibur.sql).

### Все вызовы `forWallet` в рабочих операциях

Девять обращений к сервису перечислены ниже. Сам сервис передаёт вызов в репозиторий (`W/backend/app/api/src/lib/service/singlepage/index.ts:44-46`).

| Место в `A/`                                        | Как используется результат                                                                                                     |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `billing/accounts/access/index.ts:29-40`            | Сравнение владельца с пользователем сессии для чтения и команд.                                                                |
| `billing/accounts/index.ts:262-286`                 | При выдаче предложения проверяется наличие получателя. В банк уходят ID счетов.                                                |
| `billing/accounts/overview/index.ts:186-224`        | Заголовок и вариант расчётного кошелька магазина.                                                                              |
| `billing/accounts/orders/index.ts:415-455`          | При распределении выплаты получатель по проводке должен быть покупателем заказа. Отдельно проверяются магазин и счёт списания. |
| `billing/work-payment/index.ts:224-265`             | Владелец счёта выручки задаёт получателя при резерве за работу.                                                                |
| `billing/work-payment/index.ts:314-390`             | Владелец сохранённого или текущего счёта финансирования задаёт плательщика за работу.                                          |
| `ecommerce/order/proceed/index.ts:899-926`          | Перед зачислением внешнего платежа владелец счёта должен совпадать с покупателем.                                              |
| `ecommerce/order/proceed/index.ts:1102-1156`        | Для разовой покупки и оплаченного периода подписки проверяется принадлежность исходного счёта покупателю.                      |
| `ecommerce/order/renewal/wallet.ts:230-295,401-446` | Проверяется исходный `payerWalletId`. Под блокировками повторно сверяются платёж, кошелёк и право на продление.                |

**Другие способы выбора.** `A/billing/accounts/overview/index.ts:230-338` строит список и историю из `accessible`, берёт `ownerId` из каждой связи и рекомендует личный счёт по банку, валютам и остаткам. Рекомендация может отличаться от `default`. Список плательщиков также начинается с `accessible`. При подготовке и оплате повторно проверяются покупатель и счёт (`A/billing/accounts/orders/index.ts:126-202,223-278`).

Для пополнения `A/billing/accounts/deposits.ts:13-66` исключает счета выплат и расчётов, проверяет банк и валюту, требует однозначного выбора. Для оплаты работы клиенту подходит основной или единственный подходящий счёт, исполнителю — единственный отмеченный `workPayout` либо единственный подходящий при отсутствии отметки (`A/billing/work-payment/index.ts:39-97,141-211,248-265`). Для работы без заданных счетов `A/billing/work-ledger/index.ts:106-175` создаёт основные счета в порядке ID. Остаток аванса возвращается между сохранёнными кошельками исходной операции (`index.ts:1040-1054,1097-1099,1301-1302`). История заказа находит исходную квитанцию возврата через связи в `E/models/order/backend/app/api/src/lib/service/singlepage/wallet-settlement/index.ts:974-1004,1085-1099`.

### Автор, предложение платежа и общий остаток

1. Команда `confirm` содержит ID кошелька, ID предложения и ключ повтора. RBAC блокирует кошелёк и ключ пользователя, проверяет доступ к счёту и отдельно права на магазин. Заказ обмена получает `owner.subjectId`. См. `S/sdk/model/src/lib/wallet-accounts.ts:66-85`, `A/billing/accounts/index.ts:288-337`, `S/backend/app/api/src/lib/repository/index.ts:130-159`.
2. Ecommerce сохраняет предложение как Order типа `quote`. Блокировка ищет ID предложения и счёт отправителя. Банк вызывает `authorize` до возврата прежней квитанции. Другое предложение с тем же ключом сравнивается по условиям и комиссиям. См. `E/models/order/backend/app/api/src/lib/repository.ts:132-159` и `E/relations/stores-to-products/backend/app/api/src/lib/service/singlepage/bank/index.ts:744-866`.
3. `A/billing/accounts/access/index.ts:42-78` проверяет, не использован ли ключ для того же типа операции с другого доступного счёта. Для перевода ключ Billing состоит из кошелька отправителя, типа и ключа операции. Subject в него не входит. Billing блокирует счета и валюты, вычитает резервы, проверяет доступный остаток и записывает движения в одной транзакции. См. `T/repository.ts:60-94`, `T/service/singlepage/wallet-posting/index.ts:76-83,204-260,295-315`.
4. У проводки есть отправитель и получатель. Выписка Billing включает ID встречного кошелька. В личной истории RBAC отбирает движения и итоги по запрошенным счетам. В `IAccountReceipt` поле `agentSubjectId` относится к выплате за работу. Отдельного автора обычного перевода в этом типе нет. См. `T/service/singlepage/wallet-receipt.ts:543-558`, `A/billing/accounts/overview/index.ts:452-490,531-551`, `S/sdk/model/src/lib/wallet-accounts.ts:207-248`.

**Связи участников.** В `R/service/singlepage/index.ts:35-92` для работы уже есть связь Subject с Transaction. Вариант `work` фиксирует действующего Subject. Запросы участников, рабочих квитанций и проверки сторон соединяют строки кошелька с ролями отправителя, получателя, поставщика и получателя аванса (`R/repository.ts:39-51,190-258,325-425,446-498`). Условие соединения учитывает активность строки и ID кошелька. `findParticipants` оставляет одну запись на ID транзакции в `Map`, а `principals` читает первую строку. Сейчас каждый кошелёк даёт не более одной связи.

**Два вида предложения.** Для банковского перевода ID предложения — ID заказа типа `quote`. В `A/billing/accounts/access/index.ts:99-111` проверка покупателя ищет любую связь Subject с заказом без фильтра по варианту. При покупке уже есть заказ, а попытку определяет `PaymentIntent.id`. Подготовка может повторно вернуть действующие условия. При оплате Ecommerce вызывает проверку полномочий до выдачи прежней квитанции. См. `E/models/order/backend/app/api/src/lib/service/singlepage/wallet-settlement/index.ts:526-616,737-767` и `E/relations/orders-to-billing-module-payment-intents/backend/app/api/src/lib/repository.ts:125-134`.

## Code References

- `S/sdk/client/src/lib/singlepage/wallet-accounts.ts:24-86,97-165` передаёт публичный адрес API и заголовки сессии. Обзор и история подписаны на изменения связи. `S/sdk/server/src/lib/singlepage/wallet-accounts.ts:21-50` отправляет GET или POST с `no-store`.
- `libs/modules/rbac/models/widget/frontend/component/src/lib/singlepage/subject/me/billing-module/wallet/accounts/ClientComponent.tsx:82-159,246-261,516-549` выбирает счёт из обзора, запрашивает историю и показывает квитанцию. В том же каталоге `WalletOperation.tsx:189-214` отправляет подтверждение либо запрос предложения.
- `W/frontend/component/src/lib/singlepage/admin-v2/form/index.tsx:17-55` строит форму по схеме записи с выбором обоих конечных ID. Ограничения на замену сохранённых ID применяет сервер.

### Где интерфейс использует `ownerId`

Сравнение `ownerId` с текущим Subject влияет на выбор счёта ещё до запроса к серверу. В каталоге `libs/modules/rbac/models/widget/frontend/component/src/lib/singlepage/subject/me/` проверка встречается в четырёх местах.

| Файл относительно каталога                                   | На что влияет сравнение                                           |
| ------------------------------------------------------------ | ----------------------------------------------------------------- |
| `billing-module/wallet/accounts/ClientComponent.tsx:186-190` | Доступность пополнения в рублях.                                  |
| `billing-module/wallet/accounts/AccountPolicy.tsx:36,146`    | Редактирование параметров. В карточке также показан ID владельца. |
| `billing-module/wallet/accounts/WalletFunding.tsx:84-90`     | Выбор источника средств в том же банке.                           |
| `ecommerce-module/store/wallets/ClientComponent.tsx:90-96`   | Список счетов при назначении счёта магазину.                      |

Такая же проверка отбирает счета для пополнения при оформлении заказа в `S/frontend/component/src/lib/singlepage/me/ecommerce-module/product/checkout-default/ClientComponent.tsx:147-156`. В `libs/modules/rbac/frontend/component/src/lib/admin-v2/overview/subject/admin-v2-form/Wallets.tsx:43-48` от неё зависит показ настроек выбранного счёта.

## Architecture Documentation

RBAC отвечает за полномочия Subject. Ecommerce хранит условия предложения и связи с заказом. Billing отвечает за движения, резервы и остатки. [Порядок модулей](../../../../.agents/contracts/engineering/module-dependencies.md) действует и для идентификаторов в данных. [Правила связей](../../../../.agents/contracts/engineering/backend-code-style.md#domain-data-and-relations) закрепляют одну связь на пару типов сущностей и два конечных ID в строке.

### Проверки текущего поведения

За повторное исследование прошли 35 модульных тестов в `A/billing/accounts/access/unit.spec.ts`, `A/billing/accounts/overview/unit.spec.ts` и `A/ecommerce/catalog/unit.spec.ts`, а также интеграционный тест `A/billing/accounts/store-revenue/integration.spec.ts:150-242`. Последний проверяет именно привязку `secondary` к создателю. Отдельная проверка двух владельцев и их смены описана выше.

В первом исследовании командой `npm run test:file -- <путь>` на Node 24.24.0 и npm 12.2.2 выполнены 172 теста в 12 файлах, все прошли. В `A/` это `unit.spec.ts` в каталогах `is-authorized`, `authentication/me`, `billing/accounts/access`, `billing/accounts/overview`, `billing/accounts/orders`, `billing/work-payment`, `ecommerce/order/renewal` и `ecommerce/order/proceed`. Также прошли `S/sdk/client/src/lib/singlepage/wallet-accounts.spec.ts`, `A/is-authorized/records.spec.ts` и `backend/app/api/src/lib/service/singlepage/unit.spec.ts` в `libs/modules/rbac/relations/subjects-to-roles` и `libs/modules/rbac/models/permission`. В частности, `A/billing/accounts/access/unit.spec.ts:35-55` проверяет отказ для устаревшего `delegateIds`.

Ещё два сценария изучены по коду. `A/billing/accounts/access/integration.spec.ts:30-114` проверяет повтор на том же счёте, конфликт на втором и независимый перевод другого владельца. В `T/service/singlepage/wallet-posting/integration.spec.ts:342-386` при остатке 100 и резерве 40 проходит одно из двух списаний по 50. Оба сценария проверяют другие условия. Миграция, параллельные списания и браузерные сессии в ходе исследования не запускались.

## Historical Context (from thoughts/)

[Тикет #609](../../tickets/singlepage/ISSUE-609.md) ссылается на ревизию `701d4c45` до появления `deletedAt`. [Задача #448](https://github.com/singlepagestartup/singlepagestartup/issues/448) описывает одного владельца и сохранение сторон уже принятых обязательств. В [раннем варианте](https://github.com/singlepagestartup/singlepagestartup/blob/abf2e441c6969989f8f74e08dcaa38b665c5ef92/libs/modules/rbac/relations/subjects-to-billing-module-wallets/README.md#L3-L9) делегаты находились в массиве одной строки. [Миграция 0002](../../../../libs/modules/rbac/relations/subjects-to-billing-module-wallets/backend/repository/database/src/lib/migrations/0002_living_chat.sql) удалила массив и индекс. В действующей схеме таких назначений нет.

## Related Research

Отдельных исследований #448 и #603 в активном слое `thoughts/shared/research/singlepage` нет. Текущее поведение описывают [Subject wallets](../../../../libs/modules/rbac/relations/subjects-to-billing-module-wallets/README.md), [участники транзакции](../../../../libs/modules/rbac/relations/subjects-to-billing-module-transactions/README.md) и [Billing Transaction](../../../../libs/modules/billing/models/transaction/README.md).

## Open Questions

[Уточнение к #609](../../processes/singlepage/ISSUE-609.md#plan) заменяет пример с прямой выдачей прав в исходном тикете. Владелец магазина получает доступ ко всем его расчётным кошелькам через существующие связи. При отсутствии владельцев управлять счётом некому до назначения нового владельца. Отдельные полномочия для посторонних пользователей в задачу не входят.
