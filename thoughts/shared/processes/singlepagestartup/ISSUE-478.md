---
issue_number: 478
issue_title: "Готовность SPS к работе с агентами и скорость загрузки дочерних сайтов"
repository: singlepagestartup
created_at: 2026-12-11T23:25:35Z
last_updated: 2026-12-12T09:21:33Z
status: active
current_phase: implement
---

# Process Log: ISSUE-478 - Готовность SPS к работе с агентами и скорость загрузки дочерних сайтов

## Purpose

Фиксировать результаты проверки сайта, решения по наследованию и условия перехода между этапами.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: in_progress
- Current phase: implement
- Next step: после решения владельца о готовности #486 к ревью повторить submit_pr_for_code_review.sh для открытого PR без отметки Draft.

## Phase Notes

### Create

- Summary: Согласованы публикация задачи, приоритет high, размер large и тип research.
- Outputs: [GitHub #478](https://github.com/singlepagestartup/singlepagestartup/issues/478), `thoughts/shared/tickets/singlepagestartup/ISSUE-478.md`.
- Notes: В рабочем каталоге уже были изменения зависимостей, Studio и LLM. Они вне задачи.

### Research

- Summary: Сверены исходный скан, два повтора, оба профиля PageSpeed, публичные HTTP-ответы, код и результаты #380 и #442.
- Outputs: `thoughts/shared/research/singlepagestartup/ISSUE-478.md`, [сводка в GitHub](https://github.com/singlepagestartup/singlepagestartup/issues/478#issuecomment-7638759595).
- Notes: По вопросам владельца три агента GPT-6.2 Sol high повторно проверили связи блоков, данные текущего пользователя и File Storage. Проверены HTML, DOM, размеры WebP и 117 тестов. [Дополнение в GitHub](https://github.com/singlepagestartup/singlepagestartup/issues/478#issuecomment-7639720868). Статус Research in Review подтверждён.

### Plan

- Summary: Владелец выбрал отложенную загрузку панели и редактора, sitemap и MCP, поручил выполнить эти этапы сразу. Подготовку файлов оставил редакторам, Markdown отложил.
- Outputs: `thoughts/shared/plans/singlepagestartup/ISSUE-478.md`, [сводка](https://github.com/singlepagestartup/singlepagestartup/issues/478#issuecomment-7639967949).
- Notes: Не менять используемые компоненты продукта, права, приватные данные и исходные изображения.

### Implement

- Summary: Реализованы отложенная загрузка панели и редактора, объединение параллельных запросов карты сайта и настраиваемое обнаружение MCP.
- Outputs: `thoughts/shared/handoffs/singlepagestartup/ISSUE-478-progress.md`. В плане сохранены результаты локальной проверки, в задачах #479–485 выделены последующие работы.
- Notes: [Черновик PR #486](https://github.com/singlepagestartup/singlepagestartup/pull/486) содержит реализацию c991470562. Владелец выбрал черновик без слияния и выпуска. Скрипт submit_pr_for_code_review.sh отклонил перевод черновика в Code Review. Повторная проверка подтвердила In Dev.

### Продолжение после 0.0.340

Владелец разрешил выпуск из ветки черновика #486. После 0.0.340 вернул в #478 работу над первым экраном, закрыл отдельную задачу #479 и поручил повторить внешние проверки после следующего выпуска. Данные для главной SPS обновлены через SDK с выборочным dump. Редактор чата загружается при открытии диалога. Host объявляет ещё и каталог RFC 9727, поскольку проверка Link не засчитывала ссылку только на AI Catalog.

## Incident Log

<!-- incident-count: 7 -->

### Incident 1 — В дампе и на сайте различаются идентификаторы

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: ID Widget, связи и File из дампа отсутствуют в разметке опубликованного первого экрана.
- **Root Cause**: Дамп и опубликованные записи хранят разные идентификаторы. История их создания неизвестна.
- **Fix**: Проверены вариант, якорь, путь и SHA-256 опубликованного PNG.
- **Preventive Action**: Читать связи конкретной установки через SDK и подтверждать соответствие по содержимому.
- **References**: `ISSUE-478.md`, раздел PageSpeed Insights.

### Incident 2 — Наличие текста в первом ответе не подтверждает полноту страницы

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: Первичная проверка Hero пропустила временно скрытые фрагменты с заголовками и ссылками.
- **Root Cause**: Проверялось наличие текста без сопоставления с итоговым порядком и слотами.
- **Fix**: Сопоставлены исходный ответ, DOM в браузере, связи и группировка в конкретных вариантах.
- **Preventive Action**: Проверять вложенность, подмену содержимого слота и момент появления данных.
- **References**: `ISSUE-478.md`, разделы о связях и HTML.

### Incident 3 — Неполная команда запуска Jest

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: Три набора Ecommerce остановились на импорте path-to-regexp.
- **Root Cause**: При прямом запуске Jest пропущен флаг Node из Nx.
- **Fix**: Повторный запуск с --experimental-vm-modules на Node 24.15.0 прошёл для всех 11 наборов.
- **Preventive Action**: Для выборочных тестов сверять вызов с целью jest:test.
- **References**: `nx.json:79`.

### Incident 4 — Системный Bun не запускает API

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Сервер остановился при импорте undici.
- **Root Cause**: Bun 1.3.6 не предоставляет нужную функцию markAsUncloneable.
- **Fix**: API запущен через установленный в проекте Bun 1.4.4.
- **Preventive Action**: Запускать сервер через локальную зависимость проекта.
- **References**: apps/api/server.ts, #414.

### Incident 5 — Тест товарной формы прочитал поле до загрузки редактора

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Тест не нашёл поле Description, React сообщил об асинхронном рендере за пределами act.
- **Root Cause**: После разделения импортов редактор монтируется асинхронно.
- **Fix**: Тесты ждут появления редактора перед вводом. Все 29 проверок товарных форм прошли.
- **Preventive Action**: В тестах с настоящим редактором дождаться доступного элемента и проверить сохранённые значения.
- **References**: ProductForm.spec.tsx и ClientComponent.spec.tsx в RBAC store/products.

### Incident 6 — После подготовки окружения Host не выдавал каталог MCP

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: На порту 4000 API отвечал 403. На порту 3000 Host возвращал 404 даже с локальным HTTP-адресом MCP.
- **Root Cause**: Генератор Host запускался раньше MCP и пропускал HOST_PUBLIC_MCP_URL. Проверка адресов допускала только HTTPS. Предыдущий тест использовал заданные вручную HTTPS-адреса.
- **Fix**: Генератор Host читает адрес после подготовки MCP. Для локальной разработки разрешён HTTP на loopback. Права API и MCP сохранены.
- **Preventive Action**: Проверять чистую генерацию и повторный запуск, затем читать каталог и карточку без авторизации на порту Host.
- **References**: `create_env.sh`, `apps/host/create_env.sh`, `tools/dev/create-env.test.ts`, `libs/shared/utils/src/lib/routes/mcp-discovery.ts`.

### Incident 7 — Карточка и OAuth сообщали разные имена MCP

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: После переноса карточки в MCP тестовый сервер выдал в ней имя `demo-store`, а в OAuth оставалось `SinglePageStartup MCP`.
- **Root Cause**: В метаданных защищённого ресурса имя задавалось отдельно.
- **Fix**: Карточка, инициализация и OAuth читают одну настройку сервера. Повторный запуск подтвердил имя `demo-store` в обоих документах.
- **Preventive Action**: Проверять имена при подключении и обнаружении на экземпляре с переопределёнными настройками.
- **References**: `apps/mcp/lib/server-info.ts`, `apps/mcp/lib/oauth.spec.ts`, `apps/mcp/lib/server-card.spec.ts`.

## Reusable Learnings

- Сопоставлять исходный адрес, конечную локаль и домен каждой проверки.
