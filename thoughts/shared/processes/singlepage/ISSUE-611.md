---
issue_number: 611
issue_title: "Studio. Восстановить семь страниц в Host Page и согласовать их оформление перед переносом на сайт"
repository: singlepagestartup
created_at: 2026-12-27T08:40:31Z
last_updated: 2026-12-30T01:47:52Z
status: active
current_phase: complete
---

# Process Log: ISSUE-611 — Studio. Восстановить семь страниц в Host Page и согласовать их оформление перед переносом на сайт

## Purpose

Восстановить в Studio семь действующих страниц, согласовать их оформление и перенести его на сайт.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: completed
- Current phase: complete
- Next step: Ревью [PR #625](https://github.com/singlepagestartup/singlepagestartup/pull/625). Перед слиянием повторить проверку на стенде с доступными макетами и демо-банком.

## Phase Notes

### Create

- Summary: Сверены семь маршрутов Host, связи с виджетами, реестр страниц Studio и примеры состояний. Сценарии для проверки в браузере перечислены в задаче.
- Outputs: [Локальная задача](../../tickets/singlepage/ISSUE-611.md), [GitHub #611](https://github.com/singlepagestartup/singlepagestartup/issues/611). Triage → Research Needed.
- Notes: Приоритет medium. Размер large учитывает семь страниц, два этапа работы с интерфейсом и проверку существующих действий. Внешний вид нужно согласовать в Studio до переноса на сайт.

### Research

Три независимых исследования охватили гайд, состав семи страниц в Studio и связи Host с рабочими компонентами. [Результаты](../../research/singlepage/ISSUE-611.md).

### Plan

[План](../../plans/singlepage/ISSUE-611.md) проверили три агента. Уточнили текущие пути, банковские операции, перенос фокуса, состав базового гайда и границы общих стилей. Пользователь разрешил пройти все этапы локально без промежуточного подтверждения.

### Implement

Добавлены четыре образца рабочих страниц, семь полноэкранных историй и сценарии проверки. При сравнении снимков исправлены положение кнопки создания статьи и масштаб заголовков. После визуального ревью обновлены рабочие модули сайта. У пополнения оставлены корзина и оформление в один шаг. [Проверки и отличия](../../handoffs/singlepage/ISSUE-611-progress.md).

[PR #625](https://github.com/singlepagestartup/singlepagestartup/pull/625) открыт для ревью. [Описание](../../prs/singlepage/625_description.md). Перевод задачи в Code Review на доске №2 не подтверждён.

## Incident Log

<!-- incident-count: 4 -->

### Incident 1 — Недоступны модели вспомогательных агентов

- **Phase**: Create
- **Occurrences**: 2
- **Symptom**: Агенты для поиска страниц и проверки ветки не запустились.
- **Root Cause**: Текущий аккаунт не поддерживает модели, заданные в профилях агентов.
- **Fix**: Первичная сверка выполнена напрямую по файлам репозитория и данным Git.
- **Preventive Action**: Перед распределением задач сверить доступные модели с настройками профилей.
- **References**: `.codex/agents/codebase-locator.toml`, `.codex/agents/codebase-analyzer.toml`.

### Incident 2 — Доска проекта

- **Phase**: Plan, Implement
- **Occurrences**: 2
- **Symptom**: get_issue_status не читает Project №2. При передаче PR помощник submit_pr_for_code_review остановился до публикации комментария и обновления статуса.
- **Root Cause**: GitHub отклонил GraphQL projectV2 с Resource not accessible by integration.
- **Fix**: Пользователь подтвердил локальную последовательность этапов. Фактический статус на доске неизвестен.
- **Preventive Action**: Проверять доступ к Projects отдельно от доступа к репозиторию.

### Incident 3 — Адрес личных счетов

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: Ссылка из задачи возвращает 404.
- **Root Cause**: В #609 изменился маршрут.
- **Fix**: Использовать /rbac/subjects/billing-module/wallets в Studio.
- **Preventive Action**: Сверять путь с текущим меню и записями Host.

### Incident 4 — Доступ к макетам в Host

В исходной сборке шесть страниц гостя не содержали main, а для счетов отрисовалась только оболочка. На отдельной копии базы обычный тестовый пользователь вошёл успешно. Для шести связей Page → Layout API вернул 403. На странице счетов main остался пустым. Права не меняли. Визуальные пары составлены на тестовых данных. После восстановления доступа нужна повторная проверка страниц в Host.

## Reusable Learnings

Для проверки страницы нужно проследить переход из реестра Host Page до отрисованного компонента. Например, на странице пополнения в Studio есть ссылки и пояснения, а поле суммы находится в отдельном виджете.
