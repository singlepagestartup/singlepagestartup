---
issue_number: 613
issue_title: "Права на операции каталога продавца"
start_date: 2026-12-30T14:14:47Z
plan_file: thoughts/shared/plans/singlepage/ISSUE-613.md
status: complete
completed_date: 2026-12-30
---

# Implementation Progress: ISSUE-613

**Started**: 2026-12-30
**Plan**: `thoughts/shared/plans/singlepage/ISSUE-613.md`

## Phase Progress

### Phase 1 — Действия, полномочия и транзакция

- [x] Started: 2026-12-30T14:14:47Z
- [x] Completed: 2026-12-30T14:19:16Z
- [x] Automated verification: PASSED

### Phase 2 — Клиенты и поставка

- [x] Started: 2026-12-30T14:19:16Z
- [x] Completed: 2026-12-30T14:23:53Z
- [x] Automated verification: PASSED

### Phase 3 — Проверки и ревью

- [x] Started: 2026-12-30T14:23:53Z
- [x] Completed: 2026-12-30T14:45:12Z
- [x] Automated verification: PASSED

**Incidents**: [Журнал](../../processes/singlepage/ISSUE-613.md#incident-log)

## Summary

### Changes Made

Базовая ревизия `53e1c34b58` уже содержит 28 раздельных действий каталога. Для каждого ресурса проверку прав можно изменить в Startup. Вместо единственного POST для значений атрибутов действуют три маршрута. Сервер берёт ID из пути, проверяет родителя и блокирует связи владельца до конца записи. Отказ при назначении первого владельца откатывает и магазин, и разрешение на чтение.

### Automated verification

- 31 сценарий через `npm run test:scenario:issue -- singlepagestartup N`. [#613](../../../../apps/api/specs/scenario/singlepagestartup/issue-613) — 10, #609 — 10, #612 — 7, #414 — 4.
- Для 31 действия сверены метод, путь и ID разрешения. В тесте обоих SDK транспорт передаёт запрос в Hono с подписанной сессией. Проверены отказы 403, подмена родителя, разделение PATCH и DELETE, сохранность данных, одиночная замена Startup и обновление списка, карточки и кеша каталога после успешной записи.
- [Перенос прав](../../../../apps/api/specs/scenario/test-utils/permission-transfer.ts) проверен на временных таблицах подключённой базы. Проверены штатные dump и applyRecords для двух наборов из 28 и 3 разрешений, повторная установка, обновление с ограниченной ролью, откат и восстановление из копии. В снимки вошли три новых POST, архив одного POST и публичный GET списка связей предложения с атрибутами. Связи с ролями не изменились.
- Jest — 234 проверки, включая все 176 тестов MCP. В них входят редактор, схемы и сервис каталога, интеграция с PostgreSQL, доступ к API и вызов инструмента MCP через клиент с тестовым HTTP-транспортом. В #414 серверный SDK обращается к запущенному API по HTTP. Условия резервирования и расчёта сумм сохранились. После двух прогонов убраны 338 прав GET, однозначно связанных с данными этих прогонов. Новых активных тестовых магазинов, товаров и учётных записей не осталось.
- При первой проверке прошли три сценария Chromium. `npm run test:browser:store-currency` проверяет валюту и итог для покупателя после действий продавца. `admin.grants` проверяет ID в PATCH и после повторного открытия. `admin.product-lifecycle` проходит путь от создания с гостевым чтением до окончательного удаления.
- Прошли `npm run lint`, `npm run check:framework-startup`, `npm run check:sdk-imports`, `npm run check:sdk-reads`, `node tools/dev/audit-consistency-reads.mjs`, разбор OpenAPI и 44 проверки `npm run test:tools:testing`. Шесть предупреждений ESLint и шесть мест для проверки чтений SDK относятся к неизменённым файлам.

### Дополнение после проверки витрины

[Сценарий Chromium](../../../../tools/testing/store-service/product-access.browser.spec.mjs) воспроизвёл 403 при поиске связей на открытой гостю странице товара. После установки [разрешения GET](../../../../libs/modules/rbac/models/permission/backend/repository/database/src/lib/data/2d8fb606-bc24-4ab7-b1cf-522825583bd9.json) SDK без сессии находит связь и читает 350 мл. После ограничения по роли значение доступно назначенному читателю. Изменить его читатель не может. Интерфейс карточки остался прежним.

После исправления прошли #613, `test:browser:store-currency` и новый `test:browser:store-product-access`. Для записи проверены обе комбинации отказа и успешная правка с разрешением и связью владельца. Отдельный прогон dump и applyRecords на временных таблицах подтвердил повторную установку GET без дубликатов и сохранение собственного ограничения по роли.

### Local Code Review

Проверил обработчики, сервисы, права, границы модулей, Startup, данные и потребителей SDK. Для существующего атрибута повторная проверка блокирует связи всех владельцев записи. Типы ответов получены из схем записей с учётом передачи даты по HTTP. Конфигурация тестов MCP использует те же модули ES и типы Next.js, что и приложение. Проверены TypeScript для сценариев, API, MCP, тестов MCP и Host, а также сборки Bun для API и двух точек входа MCP. Производственная сборка Host через `next build --webpack` сформировала восемь статических страниц. В итоговом сравнении с `53e1c34b58` блокирующих замечаний нет.

### Pull Request

- [x] [PR #637](https://github.com/singlepagestartup/singlepagestartup/pull/637) · [Описание и проверка](../../prs/singlepage/637_description.md)
- [x] [Комментарий к #613](https://github.com/singlepagestartup/singlepagestartup/issues/613#issuecomment-8224567161). Ревизия с кодом `e494810415` сверена с GitHub. Открыто ревью человеком.

### Final Status

- [x] All phases completed
- [x] All automated verification passed
- [x] Project status verified as Code Review

**Last updated**: 2026-12-30T19:47:33Z
