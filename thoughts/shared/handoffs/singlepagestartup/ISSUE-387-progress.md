---
issue_number: 387
issue_title: "Первый администратор на новой установке"
start_date: 2026-12-19T21:18:00Z
plan_file: thoughts/shared/plans/singlepagestartup/ISSUE-387.md
status: in_progress
---

# Implementation Progress: ISSUE-387

**Started**: 2026-12-19
**Plan**: `thoughts/shared/plans/singlepagestartup/ISSUE-387.md`

## Phase Progress

### Phase 1. Регистрация оператора

- [x] Started: 2026-12-19T21:18:00Z
- [ ] Completed: —
- [ ] Automated verification: PARTIAL — 62 модульных, 8 интеграционных тестов и 3 сценария прошли. Полный набор RBAC не завершён.

**Notes**: Пользователь подтвердил план. В GitHub после синхронизации добавлен только комментарий с этим планом.

### Phase 2. Скрипт, проверка первой установки и инструкции

- [x] Started: 2026-12-19T21:24:41Z
- [ ] Completed: —
- [x] Automated verification: PASSED — сквозной тест, повторный запуск команды, защита заполненной базы, проверка типов, форматирования и импортов в изменённых файлах.

**Notes**: Включён сквозной сценарий в tools/testing на базе без пользователей.

## Incident Log

<!-- incident-count: 3 -->

### Incident 1 — Тип контекста Hono в тесте

- **Stage**: Phase 1
- **Occurrences**: 1
- **Symptom**: Проверка типов выдала TS2769 при установке признака оператора.
- **Root Cause**: Тестовый Hono был объявлен без переменной контекста RBAC.
- **Fix**: У тестового приложения явно указан тип переменной RBAC_PRIVILEGED_CONTEXT_KEY.
- **Reusable Pattern**: Проверять тесты TypeScript отдельно от запуска Jest, где отключена диагностика ts-jest.
- **References**: [Тест обработчика](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/authentication/email-and-password/registration/index.spec.ts)

### Incident 2 — Списки RBAC возвращают только метаданные

- **Stage**: Phase 2
- **Occurrences**: 1
- **Symptom**: Регистрация вернула 201, в базе появилась Identity, но скрипт не смог найти её и завершился с кодом 1.
- **Root Cause**: В списке Identity доступны только ID и даты. Списки связей также скрывают поля участников. В имитации API на этапе исследования были полные записи.
- **Fix**: Скрипт фильтрует коллекции на сервере. Адрес, провайдера и владельца он сверяет через запросы по ID. Назначение роли ищет по двум точным ID.
- **Reusable Pattern**: Проверять установку через реальное приложение с миграциями и seed. При чтении коллекции учитывать набор полей метаданных.
- **References**: [Формат коллекции](../../../../libs/shared/backend/api/src/lib/output-schema/index.ts#L6), [первый запуск](../../../../tools/testing/first-administrator.test.ts)

### Incident 3 — Нагрузка при запуске полного набора RBAC

- **Stage**: Phase 1
- **Occurrences**: 1
- **Symptom**: При запуске двух процессов Jest система начала активно использовать файл подкачки. В последовательном запуске с лимитом памяти Jest многократно перезапускал процесс.
- **Root Cause**: В доступную память не помещался полный прогон вместе с другими процессами на машине.
- **Fix**: Остановлены только процессы проверки #387. Наборы для регистрации, Identity и личного профиля прошли по отдельности. Полный набор остался непроверенным.
- **Reusable Pattern**: На загруженной машине запускать связанные с задачей наборы по путям в одном процессе и следить за расходом памяти.
- **References**: [Конфигурация Jest](../../../../nx.json#L79), [план проверок](../../plans/singlepagestartup/ISSUE-387.md#testing-strategy)

## Summary

### Changes Made

- API принимает логин и пароль без кода только для регистрации с проверенным ключом оператора без пользовательской сессии. В момент создания новой Identity обе даты совпадают.
- Скрипт проверяет владельца Identity через API и подтверждает вход до назначения роли. Повторный запуск сохраняет учётную запись и личный профиль.
- Обновлены инструкции запуска и добавлен [сквозной тест](../../../../tools/testing/first-administrator.test.ts).

### Что проверено

- Миграции и seed на новой локальной базе PostgreSQL. До проверки и после очистки было ноль Subject, ноль Identity, одна роль `admin` без назначений.
- `npm run test:framework:first-admin` прошёл 39 проверок с реальным API и Redis. На базе с пользователем тест остановился до запуска скрипта. Проверка состояния в PostgreSQL подтвердила, что пользователь не изменился.
- Два запуска из корня проекта с вводом из `/dev/null` и отдельным процессом API завершились с кодом 0. ID владельца, Identity и обеих связей не изменились. Время подтверждения адреса совпало со временем создания Identity. На время проверки Host был выключен. Для двух дополнительных проверок локальный прокси скрыл роль или вернул другой ID из `/me`. Скрипт отклонил оба ответа до выдачи прав.
- В четырёх наборах Jest прошли 62 модульных теста. В `registration-code.integration.spec.ts` прошли 8 тестов с PostgreSQL. В `npm run test:scenario:issue -- singlepagestartup 280` прошли три сценария.
- `bash -n`, проверка размещения файлов и `git diff --check` прошли. В девяти изменённых файлах TypeScript прошли проверка типов, Prettier, ESLint и проверка импортов SDK.

### Ограничения проверок

- Полный набор модульных тестов RBAC остановлен из-за нагрузки. При последовательном запуске [проверка Stripe](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/stripe-payment.spec.ts#L579) ожидала только `idempotencyKey`. В [исходном сервисе оплаты](../../../../libs/modules/billing/models/payment-intent/backend/app/api/src/lib/service/singlepage/index.ts#L1689) передаётся ещё и `maxNetworkRetries: 0`. Ни один из этих файлов в #387 не менялся. Из интеграционных тестов RBAC запущен набор регистрации.
- `npm run check:sdk-imports` выявил 4587 нарушений в репозитории. В файлах #387 их нет.
- Пробный вход в Chromium не дошёл до формы. За 140 секунд Host не открыл страницу входа. На фоне нехватки памяти локальный API вернул 503 на части запросов и зарегистрировал тайм-ауты Redis. Причина задержки страницы не установлена. Доступ через браузер к профилю и административному интерфейсу остаётся проверить.
- Выделенные для проверки #387 локальные контейнеры, данные и временные файлы окружения удалены после прогона.

### Pull Request

- [x] PR created: [черновик PR #547 в main](https://github.com/singlepagestartup/singlepagestartup/pull/547)
- [x] PR number: 547

В коммите [b0ef87a006](https://github.com/singlepagestartup/singlepagestartup/commit/b0ef87a0061b566c2bc0c2bde354f408e13ab97a) перед публикацией повторно прошли 62 модульных теста и проверки изменённых файлов TypeScript. Сборка API через Bun прошла. Тесты с PostgreSQL и Redis проводились на этапе реализации. [Описание PR](../../prs/547_description.md) содержит результаты и ограничения. Статус задачи остаётся `In Dev`, пока PR открыт как черновик.

### Final Status

- [ ] All phases completed
- [ ] All automated verification passed
- [ ] Issue marked as Done

**Last updated**: 2026-12-19T21:59:49Z
