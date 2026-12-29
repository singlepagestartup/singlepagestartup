---
date: 2026-12-29T18:41:43Z
researcher: flakecode
git_commit: 7cc740896c6e49bd2e5788fe33ef9632257231f4
branch: main
repository: singlepagestartup
topic: "Billing. Разрешить отрицательный остаток для явно настроенных кошельков"
tags: [research, codebase, billing, wallet, rbac, ecommerce]
status: complete
last_updated: 2026-12-29
last_updated_by: flakecode
---

# Research: отрицательный остаток кошелька в Billing

**Date**: 2026-12-29
**Researcher**: flakecode
**Git Commit**: `7cc740896c6e49bd2e5788fe33ef9632257231f4`
**Branch**: `main`
**Repository**: singlepagestartup

## Research Question

Где система проверяет покрытие списания, какие операции уже допускают отрицательный остаток и что видят владелец, магазин и администратор? [Задача №608](https://github.com/singlepagestartup/singlepagestartup/issues/608) приводит пример списания 130 USD с кошелька, на котором есть 100 USD.

## Summary

У Wallet нет настройки отрицательного остатка. Сумма в PostgreSQL, расчёт доступных денег и выписка сохраняют знак. Обычный перевод отклоняется, если после списания с учётом комиссии и удержаний доступный остаток станет отрицательным. Ту же проверку проходят обмен, оплата заказа, продление через кошелёк и банковская выплата магазина.

Отдельное правило действует при расчёте за уже выполненную работу. Сервис RBAC списывает измеренную стоимость целиком, даже когда она превышает удержание и остаток покупателя. Для следующего резерва покрытие снова обязательно. Это поведение описано в `libs/modules/rbac/README.md:198` и проверяется в `billing/work-ledger/integration.spec.ts:1599–1689` сервиса Subject.

## Detailed Findings

### Проверка на подключённой базе

На момент проверки локальный `main` совпадал с `origin/main`. В PostgreSQL `localhost:5468/sps-lite-7` было 37 активных кошельков и 50 пар «кошелёк и валюта» с активными строками. Ни у одной пары сумма не была отрицательной. В журнале Wallet шесть миграций по `0005_petite_johnny_blaze` включительно. У USD настроено восемь знаков после запятой.

В одной транзакции `withConsistencyTransaction` созданы два временных кошелька с валютой USD. Вызовы шли через сервисы Billing из `libs/modules/billing/backend/app/api/src/lib/services.ts:38–66`. В таблице приведены результаты до отката.

| Действие                                                                                                     | Результат                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Перевод 130 при остатке 100                                                                                  | `Insufficient available wallet balance`. У отправителя 100, у получателя 0. По ключу операции нет квитанции.                                                           |
| Тот же запрос с дополнительным полем `allowNegativeBalance: true`                                            | `Invalid wallet operation`. Поле не входит в схему.                                                                                                                    |
| Удержание 20 и попытка перевести 110                                                                         | Доступно 80. В переводе отказано.                                                                                                                                      |
| Подготовка отрицательного остатка через внутренний `applyDelta(-110)`                                        | `findByIdStatement` вернул `total = "-10"`, `held = "20"`, `available = "-30"`. Это проверка чтения искусственно заданного остатка. Учётной команды в этой версии нет. |
| Снятие удержания                                                                                             | Общий и доступный остатки равны −10, удержано 0.                                                                                                                       |
| Начальный остаток для проверки пополнения задан равным −30. Два вызова `creditExternal` на 50 с одним ключом | Одинаковый ID квитанции, итоговый остаток 20. Внешний провайдер не вызывался.                                                                                          |

После отката отдельное чтение по ID кошельков и ключу операции вернуло ноль кошельков, остатков, связей с участниками и квитанций. Эта проверка охватывает сервисы и PostgreSQL. В ней не участвовали браузер и HTTP-авторизация.

### Хранение, блокировки и квитанции

Пути в этом разделе начинаются с `libs/modules/billing/`.

- `models/wallet/backend/repository/database/src/lib/fields/singlepage.ts:3–10` задаёт ID, даты, заголовок и вариант. В `models/wallet/backend/repository/database/src/lib/index.ts:6–11` схема вставки выводится из таблицы с исключением `deletedAt`. У модели отключены dump и seed в `models/wallet/backend/app/api/src/lib/configuration.ts:16–31`.
- `relations/wallets-to-currencies/backend/repository/database/src/lib/fields/singlepage.ts:10–20` хранит `amount` как `numeric`. Установленный триггер `sps_bg_wallet_currency_policy` блокирует валюту и кошелёк, проверяет дробную часть и допускает оба знака. Его определение совпадает с `install-wallet-policy.ts:7–17,42–46` в той же папке.
- `relations/wallets-to-currencies/backend/app/api/src/lib/service/singlepage/index.ts:43–79,204–240` блокирует валюты по ID с `FOR SHARE`, кошельки по ID с `FOR UPDATE`. Возвращает записи обоих типов. `total` суммирует активные строки одной пары. Исторически их может быть несколько. В `repository.ts:40–76` того же пакета изменение попадает в первую активную строку по ID. При отсутствии строки допустимо только первое зачисление. Ненулевой остаток любого знака препятствует отключению валюты.
- `models/transaction/backend/app/api/src/lib/service/singlepage/wallet-posting/index.ts:14–66,86–167` принимает строгую структуру. У движения положительная сумма и разные кошельки. Основание `purpose` — текст. Типы проводок заданы отдельно в `models/transaction/backend/repository/database/src/lib/fields/singlepage.ts:13–15`. Это `transfer`, `exchange`, `checkout`, `refund`, `payout` и отдельное зачисление `deposit`.
- В `wallet-posting/index.ts:204–300,439–489` блокировка ключа и поиск прежней квитанции предшествуют изменению денег. Для обычной операции ключ включает отправителя, тип и `operationKey`. Для пополнения используется область `external-credit`. Идентичный повтор возвращает прежнюю запись. Другие условия дают конфликт. Архивная операция сохраняет ключ (`wallet-reads.ts:60–94`). Блокировку задаёт `models/transaction/backend/app/api/src/lib/repository.ts:12–27`.
- После блокировки счетов сервис сверяет точность валют, суммирует поступления и расходы вместе с комиссиями для каждой пары. При отрицательной чистой дельте требуется `available + delta >= 0`. Для любого изменения действует `abs(total + delta) < 10^26`. В `wallet-posting/index.ts:314–437` сохраняются операция, участники, комиссии и связи. `wallet-receipt.ts:252–407` восстанавливает квитанцию из записей и связей.
- `models/transaction/backend/app/api/src/lib/service/singlepage/index.ts:370–402` вызывает `WalletPosting` через Startup и связывает результат с Invoice в общей транзакции. `models/payment-intent/backend/app/api/src/lib/service/singlepage/wallet-invoices.ts:48–121` проверяет уже созданную связь, связывает подтверждённое пополнение или регистрирует платёж. Ошибка при записи второй стороны или документов откатывает операцию.

### Покрытие по видам операций

Пути RBAC в таблице отсчитываются от `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/`. Для Ecommerce и Billing корни путей — `libs/modules/ecommerce/` и `libs/modules/billing/`.

| Операция                  | Действующая проверка и место в коде                                                                                                                                                                                                                                                                                                                              |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Перевод и обмен           | RBAC `billing/accounts/orders/confirm.ts:6–66` сверяет тип котировки, источник, ключ, назначение и получателя. В Ecommerce `relations/stores-to-products/backend/app/api/src/lib/service/singlepage/bank/index.ts:875–964` банк подтверждает котировку и вызывает `postWalletOperation`.                                                                         |
| Выплата магазина          | Тот же банк проверяет назначение счёта магазина и формирует `payout` (`bank/index.ts:503–523,817–818`). Подтверждение обычного перевода исключает эту цель. RBAC `ecommerce-module/store/id/order/id/payout-allocation/create.ts:24–76` распределяет уже проведённую выплату. Отдельной команды вывода денег на внешний счёт в исследованных модулях не найдено. |
| Checkout и продление      | Ecommerce `models/order/backend/app/api/src/lib/service/singlepage/wallet-settlement/index.ts:818–887` передаёт тип `checkout`. RBAC `ecommerce/order/renewal/wallet.ts:435–547` проверяет исходный кошелёк и условия под блокировками, вызывает `settlement.pay`. При нехватке средств возвращает ID заказа без успешной оплаты.                                |
| Удержания и новые резервы | Billing `models/transaction/backend/app/api/src/lib/service/singlepage/index.ts:554–565` учитывает у отправителя сумму удержания за вычетом аванса, у получателя аванса — сам аванс. RBAC `billing/work-ledger/index.ts:253–287` требует покрытия нового резерва из `total − held`.                                                                              |
| Оплата выполненной работы | RBAC `billing/work-ledger/index.ts:313–355,811–920` проверяет исполнение, заказ и удержание и применяет обе дельты напрямую. Ограничение `min` относится к израсходованной части резерва. Стоимость списывается полностью. Для оплаты фактических затрат магазина сверх резерва проверяется покрытие разницы (`1380–1404`).                                      |

## Code References

- `libs/modules/billing/models/wallet/backend/app/api/src/lib/service/singlepage/index.ts:65–105,137–165` — выписка в одном снимке, создание кошелька и управление валютами.
- `libs/modules/billing/models/wallet/sdk/model/src/lib/index.ts:29–53` и `sdk/{client,server}/src/lib/singlepage/index.ts` — `IModel`, `findByIdStatement`, строковые `total`, `held`, `available`. Маршруты выписки и полной записи отдают `private, no-store` в `backend/app/api/src/lib/controller/singlepage/index.ts:19–48`.
- `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/billing/accounts/overview/index.ts:139–218,255–301` — личные и корпоративные остатки по валютам. В соседнем `history.ts:155–254` история учитывает направление движения и комиссии. Отдельный `billing/balance/index.ts:11–31` читает только общий остаток TOKEN основного кошелька.
- `libs/modules/rbac/models/subject/sdk/{client,server}/src/lib/singlepage/wallet-accounts/index.ts` — клиент передаёт публичный адрес API и заголовки сессии, подписывается на изменение остатков и прав, скрывает данные при 401/403. HTTP-запросы используют `no-store`. Балансы возвращаются строками (`sdk/model/src/lib/wallet-accounts.ts:234–257`).
- `libs/modules/billing/models/wallet/frontend/component/src/lib/singlepage/admin-v2/details/Component.tsx:48–67` и `libs/modules/rbac/models/widget/frontend/component/src/lib/singlepage/subject/me/billing-module/wallet/accounts/WalletBalance.tsx:40–70,111–131` показывают три суммы. `libs/shared/frontend/client/utils/src/lib/currency-amount/index.ts:6–32` сохраняет знак отрицательной дроби. В компонентном тесте админки `Component.spec.tsx:47–49,94–96` есть пример `-0,76543211`.

## Architecture Documentation

### Кто может изменить кошелёк

В базе и снимках личный `PATCH /api/rbac/subjects/:id/billing-module/wallets/:walletId/currency-policy` связан с ролью `user`. Для соответствующего пути через `ecommerce-module/stores/:storeId` Permission не имеет связей с ролями. Это разрешает вход на маршрут на уровне общего обработчика. Затем оба маршрута требуют входа под указанным Subject. Для личного счёта проверяется связь с владельцем, для магазина — действующая связь `owner` и назначение счёта. В подключённой базе у роли `admin` есть корневое разрешение `* *`. Отдельных записей Permission для `/api/billing/wallets*` и `/api/billing/transactions*` при проверке не было.

Пути ниже отсчитываются от `libs/modules/rbac/models/subject/`.

- `backend/app/api/src/lib/service/singlepage/is-authorized/index.ts:213–237` — разрешение без ролей, явное назначение и корневой доступ. Снимки Permission в `libs/modules/rbac/models/permission/backend/repository/database/src/lib/data/` имеют ID `1369d33e-568f-49ef-a129-cf620dc345dd` и `7d03ca80-e4d3-49f7-8dcd-8234410bad1d`.
- `backend/app/api/src/lib/controller/singlepage/index.ts:398–422,1072–1171,1225–1232` — отдельные чтения, изменение валют, котировка, подтверждение и проверка покупателя. Контроллер подключает обработчики через Startup. У личного и корпоративного действий независимые точки переопределения.
- `sdk/{client,server}/src/lib/singlepage/index.ts:356,381,426,451` — методы изменения валют и подтверждения перевода. `sdk/model/src/lib/wallet-accounts.ts:39–42,108–161` задаёт строгие схемы. `backend/app/api/src/lib/controller/singlepage/billing-module/wallet/input.ts:6–46` исключает повтор ID из пути в теле. В `backend/app/api/src/lib/service/singlepage/billing/accounts/currency-policy.ts:9–30` сервис повторно проверяет доступ и валюты назначений под блокировкой.
- В `libs/modules/billing/models/wallet/backend/app/api/src/lib/controller/singlepage/index.ts:19–39` доступны стандартный CRUD, выписка и полная запись. У Transaction есть CRUD и чтение квитанций и связанных данных. Запись произвольной проводки через контроллер Transaction отсутствует. Пример ограничения CRUD на уровне сервиса есть в `libs/modules/billing/models/invoice/backend/app/api/src/lib/service/singlepage/index.ts:48–84`.

## Historical Context (from thoughts/)

[Тикет](../../tickets/singlepage/ISSUE-608.md) ссылается на ревизию `701d4c45` и [задачу №448](https://github.com/singlepagestartup/singlepagestartup/issues/448). В той ревизии список валют хранился у Wallet. Текущая версия использует активные связи с валютами, включая строки с нулевым остатком. Переход описан в `libs/modules/billing/models/wallet/backend/repository/database/src/lib/migrate.ts:10–86`. Проверка достаточности средств сохранилась в `wallet-posting/index.ts:287–291`.

## Related Research

В действующем слое `singlepage` отдельных исследований №448 и №608 до этой работы не было. Поведение кошельков описано в [Wallet](../../../../libs/modules/billing/models/wallet/README.md) и [Transaction](../../../../libs/modules/billing/models/transaction/README.md).

### Проверки исходного состояния

- `npm run test:scenario:issue -- singlepagestartup 609` — прошли 10 из 10 тестов. В том числе изменение валют при ненулевом балансе, перевод, сохранение истории и отзыв полномочий владельца магазина (`apps/api/specs/scenario/singlepagestartup/issue-609/store-wallets/scenario.spec.ts:51–784`).
- `npm run test:scenario:issue -- singlepagestartup 448` — прошли 18 из 18 тестов в четырёх наборах. Проверены пополнение счёта магазина, повторное подтверждение и отказ при недостаточном резерве. Маршруты Subject в сценариях кошелька вызываются через Hono внутри тестовой транзакции (`apps/api/specs/scenario/test-utils/wallet-session.ts:14–41`). Реальный провайдер и браузер в этой проверке не участвовали.
- В Jest через `--runInBand --runTestsByPath` с конфигурацией соответствующего модуля прошли 60 интеграционных и 89 модульных и компонентных тестов. Все 177 тестов проверяют исходную версию без новой команды.

| Набор Jest                                                              | Прошло | Что проверяет                                                                    |
| ----------------------------------------------------------------------- | -----: | -------------------------------------------------------------------------------- |
| Billing `wallet-posting/integration.spec.ts`                            |     18 | Точность, конкуренция, комиссии, отказ второй стороны, пополнения и повторы      |
| RBAC `billing/work-ledger/integration.spec.ts`                          |     12 | Резервы, оплата работы, авансы, отрицательный остаток и погашение                |
| RBAC `billing/accounts/access/integration.spec.ts`                      |      1 | Область ключа повтора у одного и разных владельцев                               |
| Ecommerce `stores-to-products/.../bank/integration.spec.ts`             |     29 | Checkout, подписка, обмен, распределение выплат, внешний счёт и откат при отказе |
| RBAC `wallet-accounts.spec.ts` и `ecommerce/order/renewal/unit.spec.ts` |     75 | Запросы SDK с подменой HTTP и условия автопродления                              |
| Billing `admin-v2/details/Component.spec.tsx` для Wallet                |      3 | Выписка в jsdom с подменой SDK, знак дроби, история и комиссия                   |
| Shared `currency-amount/index.spec.ts`                                  |     11 | Точность и знак при форматировании                                               |

## Open Questions

Тикет не определяет, какая команда считается учётным списанием и кому приложение даёт право менять настройку. Обычный перевод, оплата заказа и выплата сегодня используют общую проверку. Документация и тесты допускают долг без настройки при оплате уже выполненной работы. В тикете не указано, меняется ли это правило.
