---
issue_number: 524
issue_title: "RBAC: убрать refresh-токены из Web Storage и сохранить доступ к существующим аккаунтам"
start_date: 2026-12-18T07:02:32Z
plan_file: thoughts/shared/plans/singlepagestartup/ISSUE-524.md
status: complete
completed_date: 2026-12-18
---

# Implementation Progress: ISSUE-524 - Браузерные сессии RBAC

**Started**: 2026-12-18T07:02:32Z
**Plan**: [План](../../plans/singlepagestartup/ISSUE-524.md)

## Phase Progress

### Phase 1: Контракт API и отзыв

- [x] Started: 2026-12-18T07:02:32Z
- [x] Completed: 2026-12-18T07:05:53Z
- [x] Automated verification: 2026-12-18T07:05:53Z

**Notes**: Jest прошёл 153 проверки в 30 наборах. Проверены браузерная cookie, серверная пара и повторное чтение отметки отзыва.

### Phase 2: Браузерный SDK

- [x] Started: 2026-12-18T07:05:53Z
- [x] Completed: 2026-12-18T07:11:10Z
- [x] Automated verification: 2026-12-18T07:11:10Z

**Notes**: 352 теста в 48 наборах. Chromium 153 проверил две вкладки на портах 32152 и 42152 с Hono, настоящими SDK и искусственной выдачей JWT. Все шесть задержанных ответов отклонены.

### Phase 3: Совместимость и выпуск

- [x] Started: 2026-12-18T07:11:10Z
- [x] Completed: 2026-12-18T07:26:28Z
- [x] Automated verification: 2026-12-18T07:26:28Z (сравнение с исходной версией)

**Notes**: В целевой выборке прошли 366 тестов в 49 наборах. Прошли проверка прикладного кода ESLint, сборка Host, сборки API и MCP с внешним пакетом трассировки, сборка спецификации и проверка размещения. Отдельная проверка типов Host и проверка Next при сборке прошли. Дополнительный повтор tsc для Host остановлен из-за нагрузки на память. В общем прогоне прошёл 5 081 тест из 5 082. Ошибка Stripe, две ошибки типов API и пять нарушений границ зависимостей подтверждены на исходной версии. [Проверки GitHub для итоговой ревизии](https://github.com/singlepagestartup/singlepagestartup/pull/533/checks) выполняются после публикации.

## Incident Log

<!-- incident-count: 6 -->

### Incident 1 — Загрузка теста OAuth

- **Occurrences**: 1
- **Stage**: Phase 1
- **Symptom**: Один набор не дошёл до тестов из-за отсутствующей схемы метаданных.
- **Root Cause**: Заглушка всего пакета shared-utils исключила экспорты, которые читает SDK модели.
- **Fix**: Сохранены остальные экспорты и уточнена имитация заголовка Authorization.
- **Reusable Pattern**: Менять только проверяемые настройки.

### Incident 2 — Проверка 401 в jsdom

- **Occurrences**: 1
- **Stage**: Phase 2
- **Symptom**: Девять проверок упали на вызовах refetch и Response.json.
- **Root Cause**: Заглушка me ничего не возвращала. Реализация Response в jsdom поддерживает только конструктор для этой операции.
- **Fix**: Заглушка возвращает refetch, тест создаёт ответ через конструктор.
- **Reusable Pattern**: Проверять окружение набора перед использованием статических методов Response.

### Incident 3 — Отдельная сборка браузерной проверки

- **Occurrences**: 1
- **Stage**: Phase 2
- **Symptom**: Сценарий останавливался до вызова SDK.
- **Root Cause**: В отдельной сборке esbuild не было переменных окружения, подставляемых Host.
- **Fix**: Тестовой странице передан пустой объект окружения. Проверены HTTP и две вкладки.
- **Reusable Pattern**: При запуске вне Next.js задать окружение браузерной сборки.

### Incident 4 — Сборка API и проверка транзакции

- **Occurrences**: 1
- **Stage**: Phase 3
- **Symptom**: При сборке Bun не нашёл @opentelemetry/api. Запуск отдельного сценария с pg под Bun остановился при импорте undici.
- **Root Cause**: Next импортирует необязательный пакет трассировки. В локальной версии Bun 1.3.6 отсутствует используемый undici метод markAsUncloneable.
- **Fix**: Пакет трассировки оставлен внешним. Код API и MCP собран. Сценарий с БД выполнен под Node.js 24.22.3 через tsx, откат проверен.
- **Reusable Pattern**: Проверять отдельно сборку и поведение сервисов. Не добавлять зависимость в проект для локальной проверки.

### Incident 5 — Сравнение с main

- **Occurrences**: 1
- **Stage**: Phase 3
- **Symptom**: Проверки типов API и границ модулей не проходят в рабочей копии.
- **Root Cause**: В основном коде уже были две ошибки TypeScript и пять импортов входящих связей.
- **Fix**: Сравнены диагностики TypeScript с исходными файлами из Git, а импорты с исходной проверкой. Новых ошибок нет.
- **Reusable Pattern**: Сравнивать с тем же коммитом и тем же компилятором.

### Incident 6 — Общая проверка Stripe

- **Occurrences**: 1
- **Stage**: Phase 3
- **Symptom**: В 5 082 тестах упал один сценарий о разовых начислениях, stripe-payment.spec.ts:579.
- **Root Cause**: Проверка ожидает только idempotencyKey. Сервис также передаёт maxNetworkRetries со значением 0.
- **Fix**: На исходных файлах 1d35c45 повторён тот же результат. Платёжный код и ожидания оставлены без изменений.
- **Reusable Pattern**: Сравнить аргументы вызова на исходной и итоговой ревизиях до изменения проверок.

## Summary

### Changes Made

- Браузерные клиенты получают refresh в HttpOnly cookie. Серверный SDK и MCP сохраняют обмен парой. Проверка отзыва работает с закрытым полем Subject.
- Старый refresh удаляется без обмена. При входе с привязанным способом сохраняется владелец аккаунта. Добавлены проверки вкладок, исходного API, Startup и диагностики.
- Владелец разрешил повторный вход и проверку на Code Review. Для проверки Google и прокси нужен дочерний стенд с настроенным входом.

### Pull Request

- [x] PR created: [#533](https://github.com/singlepagestartup/singlepagestartup/pull/533)
- [x] PR number: 533

### Final Status

- [x] All phases completed
- [ ] All automated verification passed
- [ ] Issue marked as Done

---

**Last updated**: 2026-12-18T07:26:28Z
