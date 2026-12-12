---
issue_number: 478
issue_title: "Готовность SPS к работе с агентами и скорость загрузки дочерних сайтов"
start_date: 2026-12-12T00:26:20Z
plan_file: thoughts/shared/plans/singlepagestartup/ISSUE-478.md
status: in_progress
---

# Implementation Progress: ISSUE-478 - Готовность SPS к работе с агентами и скорость загрузки дочерних сайтов

**Started**: 2026-12-12
**Plan**: `thoughts/shared/plans/singlepagestartup/ISSUE-478.md`

## Phase Progress

### Phase 1: Загрузка административной панели и редактора

- [x] Started: 2026-12-12T00:26:20Z
- [x] Completed: 2026-12-12T00:38:54Z
- [x] Automated verification: PASSED

**Notes**: Панель, выбор раздела, просмотр и редактирование покрыты тестами. В браузере гостя проверены главная и вложенный документ.

### Phase 2: Обработка параллельных запросов sitemap

- [x] Started: 2026-12-12T00:26:20Z
- [x] Completed: 2026-12-12T00:38:54Z
- [x] Automated verification: PASSED

**Notes**: Одновременная генерация, обработка ошибки и свежесть подтверждены тестами. На локальной базе сохранены 240 URL.

### Phase 3: Обнаружение MCP и сравнение сборок

- [x] Started: 2026-12-12T00:26:20Z
- [x] Completed: 2026-12-12T00:38:54Z
- [x] Automated verification: PASSED

**Notes**: При включении обнаружения два ответа 200, при отключении два ответа 404. Сравнение 12 прогонов Lighthouse записано в плане.

### Phase 4. Первый экран и обнаружение API

- [x] Закрыта #479, её объём перенесён в #478.
- [x] Подготовлены 16 WebP и снимки данных. Исходные адреса сохранены.
- [x] Проверены выбор приоритетного файла в Hero, открытие редактора сообщений и публикация API Catalog. Локальная сборка прошла.
- [ ] Проверить запуск API и seed на восстановленной копии базы, выпустить из ветки и сравнить внешние оценки с 0.0.340. Результаты записать в #478.

## Incident Log

<!-- incident-count: 4 -->

### Incident 1 — Системный Bun не запускает API

- **Stage**: Implement
- **Occurrences**: 1
- **Symptom**: Сервер остановился при импорте undici.
- **Root Cause**: Bun 1.3.6 не предоставляет нужную функцию markAsUncloneable.
- **Fix**: API запущен через установленный в проекте Bun 1.4.4.
- **Reusable Pattern**: Запускать сервер через локальную зависимость проекта.
- **References**: apps/api/server.ts, #414.

### Incident 2 — Тест товарной формы прочитал поле до загрузки редактора

- **Stage**: Implement
- **Occurrences**: 1
- **Symptom**: Тест не нашёл поле Description, React сообщил об асинхронном рендере за пределами act.
- **Root Cause**: После разделения импортов редактор монтируется асинхронно.
- **Fix**: Тесты ждут появления редактора перед вводом. Все 29 проверок товарных форм прошли.
- **Reusable Pattern**: В тестах с настоящим редактором дождаться доступного элемента и проверить сохранённые значения.
- **References**: ProductForm.spec.tsx и ClientComponent.spec.tsx в RBAC store/products.

### Incident 3 — После подготовки окружения Host не выдавал каталог MCP

- **Stage**: Implement
- **Occurrences**: 1
- **Symptom**: На порту 4000 API отвечал 403. На порту 3000 Host возвращал 404 даже с локальным HTTP-адресом MCP.
- **Root Cause**: Генератор Host запускался раньше MCP и пропускал HOST_PUBLIC_MCP_URL. Проверка адресов допускала только HTTPS. Предыдущий тест использовал заданные вручную HTTPS-адреса.
- **Fix**: Генератор Host читает адрес после подготовки MCP. Для локальной разработки разрешён HTTP на loopback. Права API и MCP сохранены.
- **Reusable Pattern**: Проверять чистую генерацию и повторный запуск, затем читать каталог и карточку без авторизации на порту Host.
- **References**: `create_env.sh`, `apps/host/create_env.sh`, `tools/dev/create-env.test.ts`, `libs/shared/utils/src/lib/routes/mcp-discovery.ts`.

### Incident 4 — Карточка и OAuth сообщали разные имена MCP

- **Stage**: Implement
- **Occurrences**: 1
- **Symptom**: После переноса карточки в MCP тестовый сервер выдал в ней имя `demo-store`, а в OAuth оставалось `SinglePageStartup MCP`.
- **Root Cause**: В метаданных защищённого ресурса имя задавалось отдельно.
- **Fix**: Карточка, инициализация и OAuth читают одну настройку сервера. Повторный запуск подтвердил имя `demo-store` в обоих документах.
- **Reusable Pattern**: Проверять имена при подключении и обнаружении на экземпляре с переопределёнными настройками.
- **References**: `apps/mcp/lib/server-info.ts`, `apps/mcp/lib/oauth.spec.ts`, `apps/mcp/lib/server-card.spec.ts`.

## Summary

### Changes Made

После [ревью #486](https://github.com/singlepagestartup/singlepagestartup/pull/486#pullrequestreview-6312038876) карточку формирует MCP, Host публикует ссылку и получает карточку по запросу. Специальное правило для `/framework` удалено. TipTap перенесён в UI Adapter. Результаты и ограничения проверок записаны в плане.

После исправления локальной настройки MCP прошли 21 тест генератора и 56 тестов Host. На localhost оба документа доступны гостю, вызов MCP без авторизации возвращает 401.

Прошли обе сборки Next с проверкой типов и 114 тестов Jest в 12 наборах. ESLint без ошибок с одним прежним предупреждением о неиспользуемой переменной storeWalletAssignmentsHref. Проверки Prettier, bash -n и синтаксиса YAML прошли. Подробные результаты в плане. Ручная проверка от имени администратора и внешний скан после публикации остаются открытыми.

### Pull Request

- [x] PR created: [черновик #486](https://github.com/singlepagestartup/singlepagestartup/pull/486)
- [x] PR number: 486

### Final Status

- [ ] All phases completed
- [ ] All automated verification passed — отдельные проверки типов MCP и shared-utils завершаются с ошибками, указанными в плане.
- [ ] Issue marked as Done

**Last updated**: 2026-12-12T13:50:00Z
