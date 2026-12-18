---
issue_number: 524
issue_title: "RBAC: убрать refresh-токены из Web Storage и сохранить доступ к существующим аккаунтам"
repository: singlepagestartup
created_at: 2026-12-18T01:23:56Z
last_updated: 2026-12-18T07:30:46Z
status: active
current_phase: complete
---

# Process Log: ISSUE-524 - RBAC: убрать refresh-токены из Web Storage и сохранить доступ к существующим аккаунтам

## Purpose

Журнал исследования и проверки совместимости браузерных сессий RBAC.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: completed
- Current phase: complete
- Next step: Проверка владельцем в Code Review. Решение о слиянии принимает владелец.

## Phase Notes

### Create

- Summary: В GitHub открыта задача по предупреждению № 88 из проверки PR #523.
- Outputs: [#524](https://github.com/singlepagestartup/singlepagestartup/issues/524), [описание задачи](../../tickets/singlepagestartup/ISSUE-524.md).
- Notes: Входной статус в проекте — Research Needed.

### Research

- Summary: Проверены шесть способов выдачи пары, оба браузерных хранилища, поздние ответы, отзыв, адреса Host и API, зависимости MCP и переопределения Startup.
- Outputs: [Исследование](../../research/singlepagestartup/ISSUE-524.md) (`thoughts/shared/research/singlepagestartup/ISSUE-524.md`), [комментарий](https://github.com/singlepagestartup/singlepagestartup/issues/524#issuecomment-7826988610). Статус GitHub Project — Research in Review.
- Notes: На `1d35c45` прошли 338 тестов в 46 наборах. Chromium использовал искусственные ответы, схема Subject проверена отдельно. Код приложения и данные не менялись. Реальная установка, сквозной отзыв и новый CodeQL остаются за пределами исследования.

Владелец разрешил повторный вход. Описание и исследование обновлены. Сохраняются аккаунт и его связи.

### Plan

- Summary: Выделены контракт API и отзыв, браузерный SDK, совместимость и выпуск.
- Outputs: [План](../../plans/singlepagestartup/ISSUE-524.md).
- Notes: Владелец поручил [планирование](https://github.com/singlepagestartup/singlepagestartup/issues/524#issuecomment-7832996820) одному исполнителю и разрешил сразу начать разработку.

### Implement

- Summary: Добавлены HttpOnly cookie, контроль источника и смены сессии, проверка отзыва через внутреннюю запись Subject и очистка старых хранилищ.
- Outputs: [Ход работы](../../handoffs/singlepagestartup/ISSUE-524-progress.md), [PR #533](https://github.com/singlepagestartup/singlepagestartup/pull/533), [описание и проверки](../../prs/533_description.md).
- Notes: В двух вкладках Chromium проверены все шесть операций, в PostgreSQL проверены продление и отзыв с откатом тестовой транзакции. Сохранены прежние роли сервисов и SDK. Миграций нет.

## Incident Log

<!-- incident-count: 10 -->

### Incident 1 — Запуск Jest с зависимостями ESM

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: При первом запуске 27 из 43 наборов не загрузились. Jest сообщил об импортах `path-to-regexp` и `uuid`.
- **Root Cause**: При прямом запуске Jest без поддержки модулей в VM загрузчик попытался прочитать ESM как CommonJS.
- **Fix**: На Node.js 24.22.3 с `--experimental-vm-modules` прошли все 43 набора, затем 46 в расширенной выборке.
- **Preventive Action**: При повторе использовать полную команду из исследования.
- **References**: `jest.server-preset.js`, [команда](../../research/singlepagestartup/ISSUE-524.md#что-проверено).

### Incident 2 — Проверка отзыва зависит от формы записи Subject

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: Описание отзыва всех токенов в #311 и проходящий тест продления не подтверждают отзыв при настоящем чтении через SDK.
- **Root Cause**: Тест передаёт поле отзыва вручную. Публичная схема записи это поле исключает.
- **Fix**: Сопоставлены внутренний и HTTP-пути чтения. Поведение выходной схемы подтверждено на искусственной записи. Изменений реализации не было.
- **Preventive Action**: Проверять отзыв на стыке сервиса и реального источника данных. Сохранить закрытость служебных полей.
- **References**: [Проверка отзыва](../../research/singlepagestartup/ISSUE-524.md#что-происходит-при-выходе).

### Incident 3 — Повтор чтения GitHub Project

- **Phase**: Research
- **Occurrences**: 2
- **Symptom**: После публикации комментария GitHub CLI вернул `unknown owner type` при чтении Project #2.
- **Root Cause**: Запрос списка элементов не вернул данные проекта. В том же сеансе GitHub CLI сообщил о тайм-ауте TLS. Причина ошибки определения владельца не установлена.
- **Fix**: При повторе с `GH_RETRY_FAIL_FAST_CONNECTIVITY=0` и теми же настройками владельца helper перевёл задачу в Research in Review. Повторное чтение подтвердило статус и комментарий.
- **Preventive Action**: При частичном выполнении отдельно проверять комментарий и статус проекта.
- **References**: `.claude/helpers/get_project_item_id.sh`, `.claude/helpers/get_issue_status.sh`, `.claude/helpers/update_issue_status.sh`.

### Incident 4 — Загрузка теста OAuth

- **Occurrences**: 1
- **Stage**: Phase 1
- **Symptom**: Один набор не дошёл до тестов из-за отсутствующей схемы метаданных.
- **Root Cause**: Заглушка всего пакета shared-utils исключила экспорты, которые читает SDK модели.
- **Fix**: Сохранены остальные экспорты и уточнена имитация заголовка Authorization.
- **Reusable Pattern**: Менять только проверяемые настройки.

### Incident 5 — Проверка 401 в jsdom

- **Occurrences**: 1
- **Stage**: Phase 2
- **Symptom**: Девять проверок упали на вызовах refetch и Response.json.
- **Root Cause**: Заглушка me ничего не возвращала. Реализация Response в jsdom поддерживает только конструктор для этой операции.
- **Fix**: Заглушка возвращает refetch, тест создаёт ответ через конструктор.
- **Reusable Pattern**: Проверять окружение набора перед использованием статических методов Response.

### Incident 6 — Отдельная сборка браузерной проверки

- **Occurrences**: 1
- **Stage**: Phase 2
- **Symptom**: Сценарий останавливался до вызова SDK.
- **Root Cause**: В отдельной сборке esbuild не было переменных окружения, подставляемых Host.
- **Fix**: Тестовой странице передан пустой объект окружения. Проверены HTTP и две вкладки.
- **Reusable Pattern**: При запуске вне Next.js задать окружение браузерной сборки.

### Incident 7 — Сборка API и проверка транзакции

- **Occurrences**: 1
- **Stage**: Phase 3
- **Symptom**: При сборке Bun не нашёл @opentelemetry/api. Запуск отдельного сценария с pg под Bun остановился при импорте undici.
- **Root Cause**: Next импортирует необязательный пакет трассировки. В локальной версии Bun 1.3.6 отсутствует используемый undici метод markAsUncloneable.
- **Fix**: Пакет трассировки оставлен внешним. Код API и MCP собран. Сценарий с БД выполнен под Node.js 24.22.3 через tsx, откат проверен.
- **Reusable Pattern**: Проверять отдельно сборку и поведение сервисов. Не добавлять зависимость в проект для локальной проверки.

### Incident 8 — Сравнение с main

- **Occurrences**: 1
- **Stage**: Phase 3
- **Symptom**: Проверки типов API и границ модулей не проходят в рабочей копии.
- **Root Cause**: В основном коде уже были две ошибки TypeScript и пять импортов входящих связей.
- **Fix**: Сравнены диагностики TypeScript с исходными файлами из Git, а импорты с исходной проверкой. Новых ошибок нет.
- **Reusable Pattern**: Сравнивать с тем же коммитом и тем же компилятором.

### Incident 9 — Общая проверка Stripe

- **Occurrences**: 1
- **Stage**: Phase 3
- **Symptom**: В 5 082 тестах упал один сценарий о разовых начислениях, stripe-payment.spec.ts:579.
- **Root Cause**: Проверка ожидает только idempotencyKey. Сервис также передаёт maxNetworkRetries со значением 0.
- **Fix**: На исходных файлах 1d35c45 повторён тот же результат. Платёжный код и ожидания оставлены без изменений.
- **Reusable Pattern**: Сравнить аргументы вызова на исходной и итоговой ревизиях до изменения проверок.

### Incident 10 — Проверка адреса в тесте SDK

- **Occurrences**: 1
- **Stage**: Phase 3
- **Symptom**: CodeQL обнаружил неэкранированные точки в проверке адреса тестового API. Исходная запись секрета из предупреждения № 88 в отчёте PR отсутствовала.
- **Root Cause**: Регулярное выражение для имени хоста допускало произвольный символ на месте точки.
- **Fix**: В тесте сравнивается точный origin разобранного URL. Рабочий код не затронут.
- **Reusable Pattern**: Сравнивать origin в тестах через URL. При проверке GitHub смотреть итоговую проверку CodeQL и аннотации вместе со статусом задачи анализа.

## Reusable Learnings

- Поиск ключа в localStorage не выявляет копии внутри сериализованных результатов. Для проверок хранения полезно проследить искусственное значение через SDK, журнал событий и оба хранилища после выхода.
- При проверке межвкладочных сценариев различать запись в браузере и действительность сессии на сервере.
