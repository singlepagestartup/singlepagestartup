---
issue_number: 448
issue_title: "Связать магазины с расчётными кошельками, а заказы — с денежными операциями"
repository: singlepagestartup
created_at: 2026-11-28T10:38:12Z
last_updated: 2026-11-30T20:18:41Z
status: active
current_phase: research
---

# Process Log: ISSUE-448 — Связать магазины с расчётными кошельками, а заказы — с денежными операциями

## Purpose

Связать требования к расчётам по заказам с критериями приёмки для товаров, работы ИИ и денежных счетов.

## Phase Status

- Create: completed
- Research: completed
- Plan: not_started
- Implement: not_started
- Current phase: research
- Next step: проверка исследования и эскизов владельцем, затем core/20-plan после перехода в Ready for Plan

## Phase Notes

### Create

- Summary: Подготовлены сценарии, границы модулей и условия совместимости.
- Outputs: [GitHub issue](https://github.com/singlepagestartup/singlepagestartup/issues/448), [тикет](../../tickets/singlepagestartup/ISSUE-448.md), Project singlepagestartup #2, Triage → Research Needed.
- Notes: Приоритет medium, размер large. Исследование исходников и проектирование реализации относятся к следующей фазе.

### Research

- Summary: Ветка `codex/issue-448-wallet-settlements` создана от `origin/main` на `3b66bab1a5` после слияния #444. Зафиксированы действующие проводки, резервы, условия checkout и права чтения. Карточка показывает расходы покупателя по однозначно связанным задачам. Для #448 остаются назначение кошелька магазина, перевод без магазина и задачи и распределение фактических операций по заказам.
- Outputs: [Исследование](../../research/singlepagestartup/ISSUE-448.md), [обсуждение #448](https://github.com/singlepagestartup/singlepagestartup/issues/448).
- Notes: Прошли 37 модульных тестов в четырёх наборах. Сценарии с PostgreSQL и сценарии ИИ проверены по исходникам. Планирование ожидает проверки исследования.

### Дополнение по фронтенду

- В первоначальном исследовании карточка покупателя рассматривалась как получатель данных. Оставались открытыми выбор способа оплаты, настройки магазина, права продавца на возврат и видимость затрат.
- [Дополнение с маршрутами и эскизами](../../research/singlepagestartup/ISSUE-448-frontend.md) сопоставляет эти сценарии с рабочими компонентами. Скриншоты существующего примера Studio и отдельные эскизы хранятся в [issue-448-evidence](issue-448-evidence/).
- Проверка: 122 интерфейсных теста в шести наборах Jest, открытие карточки Studio в Chrome на 390 и 1000 px и скачивание демонстрационного чека. Денежные действия на эскизах не исполняются.

### Plan

Фаза ожидает начала.

### Implement

Фаза ожидает начала.

## Incident Log

<!-- incident-count: 2 -->

### Incident 1 — Недоступные модели специализированных исследователей

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: Адаптеры исследователей завершились до чтения исходников.
- **Root Cause**: Настроенные модели `gpt-5.4` и `gpt-5.4-mini` недоступны для текущего типа аккаунта.
- **Fix**: Три исследователя на доступной модели выполнили роли анализа кода и поиска аналогов в рабочем дереве #448.
- **Preventive Action**: При таком ответе использовать доступную модель с тем же описанием роли и областью проверки.
- **References**: `.codex/agents/codebase-analyzer.toml`, `.codex/agents/codebase-pattern-finder.toml`.

### Incident 2 — Запуск выбранных тестов в новом рабочем дереве

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: Jest остановился при импорте ESM-зависимости. Затем набор обработчиков провайдеров потребовал параметры роли PostgreSQL при создании сервисов.
- **Root Cause**: Прямому запуску Jest требовался режим VM modules. Сборка сервисов проверяет имя и пароль роли даже при подменённом подтверждении платежа.
- **Fix**: Node 24.22.3 с `--experimental-vm-modules` и фиктивные параметры БД для модульного набора. Пройдены все 37 тестов. Временная ссылка на установленные зависимости удалена.
- **Preventive Action**: При повторе этих модульных тестов задать режим ESM и тестовые параметры приложения.
- **References**: `jest.server-preset.js`, `libs/shared/backend/database/config/src/lib/postgres.ts`, `provider-settlement.spec.ts`.

## Reusable Learnings

Примеры потребителей проверяют границы общей возможности фреймворка.
