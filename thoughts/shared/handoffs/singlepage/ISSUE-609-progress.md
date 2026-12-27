---
issue_number: 609
issue_title: "Доступ владельцев магазина к расчётным кошелькам"
start_date: 2026-12-27T19:32:19Z
plan_file: thoughts/shared/plans/singlepage/ISSUE-609.md
status: complete
completed_date: 2026-12-27
---

# Implementation Progress: ISSUE-609 — Доступ владельцев магазина к кошелькам

**Started**: 2026-12-27
**Plan**: `thoughts/shared/plans/singlepage/ISSUE-609.md`

## Phase Progress

### Phase 1: Состояния кабинета в Studio

- [x] Started: 2026-12-27T19:32:19Z
- [x] Completed: 2026-12-27T19:39:46Z
- Chromium · 390 и 1440 пикселей. Проверены состояния двух владельцев в Studio, отзыв доступа в открытой форме, история без подтверждения, отсутствие доступа, размещение и выбор счёта при покупке.
- [x] Automated verification: `studio:validate` и две проверки состояний формы.

### Phase 2: Маршруты Subject и проверки связей

- [x] Started: 2026-12-27T19:39:46Z
- [x] Completed: 2026-12-27T20:16:51Z
- [x] Automated verification: Наборы разрешений для двух владельцев в #609, `check:framework-startup`, `check:backend-inheritance`.

### Phase 3: Расчёты и смена владельцев

- [x] Started: 2026-12-27T19:39:46Z
- [x] Completed: 2026-12-27T20:16:51Z
- [x] Automated verification: Повтор подтверждения, откат при ошибке аудита, резерв 40 и два запроса на списание по 50 в #609.

### Phase 4: Кабинет и SDK

- [x] Started: 2026-12-27T19:39:46Z
- [x] Completed: 2026-12-27T20:16:51Z
- [x] Automated verification: 43 метода серверного SDK. В MCP предварительный просмотр не изменил данные, изменение от пользователя вернуло 403, от администратора 201.

### Phase 5: Приёмка на существующих данных

- [x] Started: 2026-12-27T19:39:46Z
- [x] Completed: 2026-12-27T20:16:51Z
- [x] Automated verification: Сценарии #609 и #448, повторное чтение прав после seed.

**Notes**: После синхронизации плана в GitHub добавлена [сводка маршрутов и разрешений](https://github.com/singlepagestartup/singlepagestartup/issues/609#issuecomment-8128502035). Требования совпадают с планом.

**Incidents**: [Журнал задачи](../../processes/singlepage/ISSUE-609.md#incident-log).

## Summary

### Changes Made

- В базе разработки загружены 43 пары Permission и связи с ролью user. У двух прежних разрешений и связей указана дата удаления. Повторный seed не изменил число активных разрешений.
- В сценарии #609 проверены смена владельцев без смены счёта, повтор перевода и независимые права на историю и подтверждение.

### Code Review

- Сопоставлены контроллер, обе версии SDK, OpenAPI и 90 строк стандартного seed. Все 43 маршрута имеют действующие связи с ролью `user`. Два старых пути отсутствуют. У двух прежних разрешений и двух связей заполнено `deletedAt`.
- В PostgreSQL проверены доступ после удаления последнего владельца и нового назначения, отказ до обработчика, блокировки при списании и откат при ошибке аудита. Выборка участников снова показывает получателя личного перевода. Кошельки магазина не наследуют права от прежней личной записи.
- В Chromium проверены 14 комбинаций экранов Studio и ширины окна, два открытых кабинета с удалением и возвратом связи, пополнение через Dummy и история. Оба браузерных теста запускаются через `bash tools/testing/browser.sh` с путём к `./tools/testing/store-wallet-owners.browser.spec.mjs` или `./tools/testing/wallet-deposit.browser.spec.mjs`.
- Прошли сборка Host, сборка API через Bun, типы изменённых файлов, `npm run lint`, `check:framework-startup`, `check:sdk-imports`, `studio:validate`, 3014 модульных тестов RBAC, 12 проверок подписок и 19 проверок #448 и #609. Тесты вызовов MCP выполнялись через связанный клиент и сервер в памяти в транзакции с откатом.
- В повторном прогоне RBAC прошли все 308 интеграционных тестов в 57 наборах. В Billing прошли все 87 проверок. В Ecommerce прошли 58 из 59. В `stores-to-crm-module-funnels` общий счётчик возвращает 2 вместо 1. Повторный запуск на [базовой ревизии](https://github.com/singlepagestartup/singlepagestartup/commit/a14326272c6e91e53a1946c829067ce8fa567db3) дал ту же ошибку. Выборка этой связи в #609 не менялась.

### Pull Request

- [x] PR created: [Управление расчётными кошельками через владельцев магазина](https://github.com/singlepagestartup/singlepagestartup/pull/614)
- [x] PR number: 614

### Final Status

- [x] All phases completed
- [ ] All automated verification passed
- [ ] Issue marked as Done

---

**Last updated**: 2026-12-27T20:22:53Z
