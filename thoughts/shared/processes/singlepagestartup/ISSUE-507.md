---
issue_number: 507
issue_title: "Настроить файл подтверждения IndexNow при создании и деплое проекта"
repository: singlepagestartup
created_at: 2026-12-16T00:43:46Z
last_updated: 2026-12-19
status: active
current_phase: complete
---

# Process Log: ISSUE-507 - IndexNow

## Purpose

Выпустить файл подтверждения, ручную отправку из настроек и ночную сверку в Agent в общей ветке с #299 и #504.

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

- [Согласованный план](../../plans/singlepagestartup/ISSUE-507.md) включает ручную отправку, проверку DNS и ночной обход через Agent.
- [Комментарий к плану](https://github.com/singlepagestartup/singlepagestartup/issues/507#issuecomment-7848311354).
- [Дополнение к плану](https://github.com/singlepagestartup/singlepagestartup/issues/507#issuecomment-7849599351) предусматривало запуск после seed. От этого решения отказались 19 декабря.

### Implement

- [PR #544](https://github.com/singlepagestartup/singlepagestartup/pull/544) объединяет #299, #504 и #507 в ветке `codex/issue-299`. Отдельная ветка для #507 не нужна.
- После замечаний к этапу 4 сервис Host Page учитывает товары и категории eCommerce, характеристики предложений и вложенные компоненты Website Builder. Для поиска страниц он использует реестр публичного контента проекта.
- В предыдущей версии seed сохранял признаки изменений. Адреса для отправки API выбирает из общего с Sitemap списка `Page.urls()` без вызовов `populate`.
- [Отчёт о проверке](../../handoffs/singlepagestartup/ISSUE-507-progress.md) фиксирует границы проверки в браузере и условия запуска в production. Доставка в поисковые системы и подтверждение в Ahrefs требуют отдельной рабочей проверки.

### Доработка после проверки на production

Владелец подтвердил запуск в 04:00 МСК, ручную отправку до срока и удаление интеграции с seed. В том же PR добавлены две служебные таблицы Host Page, задание Agent и досрочная отправка. Первый обход запоминает хеши без отправки всей карты. В настройках страниц услуг и статей применяется гостевая проверка публичного содержимого.

## Incident Log

<!-- incident-count: 4 -->

### Incident 1 — Версии Bun

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: API не запустился с системной версией Bun 1.3.6. Библиотека undici вызвала отсутствующий метод.
- **Root Cause**: В окружении системный Bun имел приоритет над версией проекта.
- **Fix**: Локальный API и тестовые данные запущены с Bun 1.4.4 из зависимостей проекта.
- **Preventive Action**: При ручном запуске проверить версию исполняемого файла.
- **References**: `package.json`, `apps/api/server.ts`.

### Incident 2 — Redis при запуске прежнего обработчика seed

При первом тесте в отдельном процессе запись в Redis началась до готовности соединения. Явный вызов `connect()` теперь ждёт события `ready` в пределах `KV_CONNECT_TIMEOUT_MS`. Повторный запуск в двух процессах подтвердил передачу адресов между seed и API.

### Incident 3 — Потеря блокировки во время построения списка

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: При построении списка дольше 90 секунд следующая запись отклонялась.
- **Root Cause**: Во время обхода маршрутов блокировка не продлевалась.
- **Fix**: API продлевает её каждые 30 секунд и проверяет владельца перед записью. Независимый тест повторил медленное чтение с исправлением.
- **Preventive Action**: При проверке новой точки запуска учитывать время до обработки первого пакета.
- **References**: `Host Page / indexing / leasedCandidates`.

### Incident 4 — Отказ при чтении страниц

- **Phase**: Implement
- **Occurrences**: 2
- **Symptom**: В двух запусках параллельно со сборкой Host срабатывал таймаут хранилища лимитов. В первом случае 32 запроса содержимого получили 503.
- **Root Cause**: В журнале API зафиксирован таймаут хранилища лимитов в 250 мс.
- **Fix**: Повторная проверка прочитала 112 из 112 страниц. Сбой чтения не даёт разрешения публиковать URL.
- **Preventive Action**: Отдельно проверять число пропущенных страниц и повторять обход при восстановлении зависимостей.
- **References**: `Host Page / indexing / fingerprint`.

## Reusable Learnings

При проверке SEO сравнивать канонический URL и видимое содержимое. Порядок прихода частей HTML у одной и той же страницы может различаться.
