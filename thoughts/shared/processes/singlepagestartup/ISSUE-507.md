---
issue_number: 507
issue_title: "Настроить файл подтверждения IndexNow при создании и деплое проекта"
repository: singlepagestartup
created_at: 2026-12-16T00:43:46Z
last_updated: 2026-12-18
status: active
current_phase: complete
---

# Process Log: ISSUE-507 - IndexNow

## Purpose

Выпустить файл подтверждения, ручную отправку из настроек и опциональный запуск после seed в общей ветке с #299 и #504.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: completed
- Current phase: complete
- Next step: code review / merge

## Phase Notes

### Create

- [#507](https://github.com/singlepagestartup/singlepagestartup/issues/507) описывает проверку файла в Ahrefs. Владелец добавил ручную отправку в SPS.

### Research

- [Результаты](../../research/singlepagestartup/ISSUE-507.md) и [комментарий](https://github.com/singlepagestartup/singlepagestartup/issues/507#issuecomment-7848264224). Сверка нужна после обновления Host, в том числе при переносе статей через seed.

### Plan

- [Согласованный план](../../plans/singlepagestartup/ISSUE-507.md) ограничивает первую версию ручным запуском, проверкой DNS и текущим ответом IndexNow.
- [Комментарий к плану](https://github.com/singlepagestartup/singlepagestartup/issues/507#issuecomment-7848311354).
- [Дополнение к плану](https://github.com/singlepagestartup/singlepagestartup/issues/507#issuecomment-7849599351) по запросу владельца вводит запуск после seed. Для этого владелец включает `INDEXNOW_AFTER_SEED` в production.

### Implement

- [PR #544](https://github.com/singlepagestartup/singlepagestartup/pull/544) объединяет #299, #504 и #507 в ветке `codex/issue-299`. Отдельная ветка для #507 не нужна.
- После замечаний к этапу 4 сервис Host Page учитывает товары и категории eCommerce, характеристики предложений и вложенные компоненты Website Builder. Для поиска страниц он использует реестр публичного контента проекта.
- По замечанию владельца после ревью seed сохраняет признаки изменений. Адреса для отправки API выбирает из общего с Sitemap списка `Page.urls()` без вызовов `populate`.
- [Отчёт о проверке](../../handoffs/singlepagestartup/ISSUE-507-progress.md) фиксирует границы проверки в браузере и условия запуска в production. Доставка в поисковые системы и подтверждение в Ahrefs требуют отдельной рабочей проверки.

## Incident Log

<!-- incident-count: 1 -->

### Incident 1 — Версии Bun

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: API не запустился с системной версией Bun 1.3.6. Библиотека undici вызвала отсутствующий метод.
- **Root Cause**: В окружении системный Bun имел приоритет над версией проекта.
- **Fix**: Локальный API и тестовые данные запущены с Bun 1.4.4 из зависимостей проекта.
- **Preventive Action**: При ручном запуске проверить версию исполняемого файла.
- **References**: `package.json`, `apps/api/server.ts`.

### Redis при запуске seed

При первом тесте в отдельном процессе запись в Redis началась до готовности соединения. Явный вызов `connect()` теперь ждёт события `ready` в пределах `KV_CONNECT_TIMEOUT_MS`. Повторный запуск в двух процессах подтвердил передачу адресов между seed и API.

## Reusable Learnings

При проверке SEO сравнивать канонический URL и видимое содержимое. Порядок прихода частей HTML у одной и той же страницы может различаться.
