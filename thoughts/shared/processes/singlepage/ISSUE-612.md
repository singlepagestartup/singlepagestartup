---
issue_number: 612
issue_title: "RBAC. Разделить действия CRM по маршрутам и разрешениям Subject"
repository: singlepagestartup
created_at: 2026-12-27T19:15:42Z
last_updated: 2026-12-30T09:15:42Z
status: active
current_phase: complete
---

# Process Log: ISSUE-612 — RBAC. Разделить действия CRM по маршрутам и разрешениям Subject

## Purpose

RBAC. Разделить действия CRM по маршрутам и разрешениям Subject

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: completed
- Current phase: complete
- Next step: code review / merge

## Phase Notes

### Create

- Summary: Для каждого действия нужны самостоятельные права, проверки связей и возможность переопределить одну операцию в Startup.
- Outputs: [Локальная задача](../../tickets/singlepage/ISSUE-612.md), [GitHub #612](https://github.com/singlepagestartup/singlepagestartup/issues/612). Triage → Research Needed.
- Notes: По итогам разбора #609. Приоритет high и размер large — предварительная оценка по очерёдности и объёму переноса.

### Research

- Summary: В main уже есть 17 действий с отдельными Permission. Проверены шаблоны, связи с ролями и архив старого POST в подключённой базе.
- Outputs: [Матрица маршрутов, методов SDK и потребителей](../../research/singlepage/ISSUE-612.md).
- Notes: Владелец и агент проверяются до блокировки кошелька. Повторная проверка воронки допускает менеджера.

### Plan

- Summary: Подтверждены проверка владения под блокировкой, сценарии раздельных прав, оба SDK, вторая сессия, Startup и перенос прав.
- Outputs: [План](../../plans/singlepage/ISSUE-612.md).
- Notes: Штатная выгрузка Permission и связей совпала с 18 целевыми снимками. Для Bun нужен локальный бинарный файл из `node_modules/.bin`.

### Implement

- Summary: После блокировки кошелька операция проверяет связь владельца и сотрудника с магазином. При записи воронки проверяется владение. До исправления оба сценария изменения прав возвращали 200, после него возвращают 403.
- Outputs: [PR #626](https://github.com/singlepagestartup/singlepagestartup/pull/626), [проверки](../../handoffs/singlepage/ISSUE-612-progress.md), [сценарии](../../../../apps/api/specs/scenario/singlepagestartup/issue-612/crm-actions/scenario.spec.ts), [инструкция по обновлению](../../../../libs/modules/rbac/models/subject/README.md#store-crm-permissions-and-rollback).
- Notes: В GitHub Projects подтверждён статус Code Review. В [трёх сценариях Chromium](../../../../tools/testing/store-service/crm.browser.spec.mjs) проверены две сессии, отзыв доступа в ожидании блокировки и восстановление доступа. [Проверки 17 действий и переноса прав](../../../../apps/api/specs/scenario/singlepagestartup/issue-612/permissions/scenario.spec.ts) теперь запускаются вместе с остальными сценариями #612. Временные таблицы в подключённой БД позволили проверить установку и восстановление прежних прав без замены рабочих записей.

## Incident Log

<!-- incident-count: 4 -->

### Incident 1 — Исходный диспетчер уже удалён

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: В main отсутствует сервис из описания задачи.
- **Root Cause**: [PR #614](https://github.com/singlepagestartup/singlepagestartup/pull/614) перенёс команды после создания #612.
- **Fix**: Сверил 15 веток в `a14326272` с 17 действующими маршрутами и снимками.
- **Preventive Action**: При проверке использовать прежние команды как перечень сценариев, текущие методы — как точки входа.
- **References**: `3a3fe35db1`, `34fdafd81f`.

### Incident 2 — Системный Bun не загрузил undici

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: При чтении штатной выгрузки отсутствовала функция `markAsUncloneable`.
- **Root Cause**: В PATH первым был Bun 1.3.6.
- **Fix**: Выгрузка прошла с Bun 1.5.0 из зависимостей репозитория.
- **Preventive Action**: При прямом запуске из корня добавить в начало PATH абсолютный путь к `node_modules/.bin`.
- **References**: `package.json`, `apps/api/src/db/dump.ts`.

### Incident 3 — Jest не загрузил зависимость ESM

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: При прямом запуске пяти наборов RBAC до тестов возникла ошибка загрузки `path-to-regexp`.
- **Root Cause**: Для прямого запуска Jest не был включён режим модулей Node.
- **Fix**: Все 31 тест прошли с `NODE_OPTIONS=--experimental-vm-modules`.
- **Preventive Action**: При прямом запуске использовать тот же параметр, что и в сценариях.
- **References**: `tools/testing/scenario-runner.mjs`.

### Incident 4 — Связи мешали очистке тестовых записей

- **Phase**: Implement
- **Occurrences**: 2
- **Symptom**: После успешной проверки в интерфейсе PostgreSQL отклонил удаление воронки, а в другом прогоне — сотрудника.
- **Root Cause**: На воронку ещё ссылалась строка связи с этапом. При добавлении проверки очистки кошелька удаление сотрудника оказалось раньше удаления связи со счётом.
- **Fix**: Связи теперь удаляются до воронки, а кошелёк — до сотрудника. Удалил данные прерванных прогонов и проверил их отсутствие по ID в PostgreSQL.
- **Preventive Action**: При изменении очистки повторять сценарии с открытым счётом, без него и с этапами воронки.
- **References**: [Очистка магазина](../../../../tools/testing/store-crm-fixture.ts).

## Reusable Learnings
