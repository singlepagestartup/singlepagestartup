---
issue_number: 489
issue_title: "Потоковая выдача приватных файлов по ролям для блога и чатов"
repository: singlepagestartup
created_at: 2026-12-13T23:46:44Z
last_updated: 2026-12-14T00:21:38Z
status: complete
current_phase: complete
---

# Process Log: ISSUE-489 - Потоковая выдача приватных файлов по ролям для блога и чатов

## Purpose

Журнал проверки доступа к приватным файлам блога и чатов.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: completed
- Current phase: complete
- Next step: code review / merge

## Phase Notes

### Create

- Summary: Групповой доступ к одному файлу и потоковая выдача с сервера SPS.
- Outputs: thoughts/shared/tickets/singlepagestartup/ISSUE-489.md, https://github.com/singlepagestartup/singlepagestartup/issues/489
- Notes: Владелец делегировал ведение задачи и промежуточные проверки руководителю разработки. Финальное ревью кода проводит владелец.

### Research

- Summary: Три независимые проверки охватили хранилище, RBAC, Social, Blog и клиентские SDK.
- Outputs: thoughts/shared/research/singlepagestartup/ISSUE-489.md
- Notes: Проверены вызовы в действующих обработчиках и исключения из кэша.

### Plan

- Summary: Проверка прав остаётся в RBAC. File Storage отвечает за байты и общий ответ.
- Outputs: thoughts/shared/plans/singlepagestartup/ISSUE-489.md
- Notes: Руководитель разработки утвердил этапы по поручению владельца. Старые публичные файлы требуют отдельного переноса.

### Implement

- Summary: File Storage передаёт поток после проверки RBAC. Доступ к курсу задаёт роль, в группе требуется текущее участие.
- Outputs: https://github.com/singlepagestartup/singlepagestartup/pull/490, thoughts/shared/handoffs/singlepagestartup/ISSUE-489-progress.md
- Notes: Оба сквозных сценария прошли. Проверены воспроизведение и отзыв роли в браузере. В журнале перечислены ошибки исходной ветки. Финальный код проверяет владелец.

## Incident Log

<!-- incident-count: 8 -->

### Incident 1 — Устаревший сценарий #376

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: В материалах #376 доступ к статье проверяется через удалённую операцию.
- **Root Cause**: c5bf960d5d удалил обработчик и SDK.
- **Fix**: Проверена текущая композиция Host и RBAC.
- **Preventive Action**: Сверять старые проверки с вызываемым вариантом и зарегистрированным маршрутом.
- **References**: ISSUE-376-reviews.md, c5bf960d5d

### Incident 2 — Версия Bun и undici

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: API завершился при создании CacheStorage.
- **Root Cause**: В системном Bun 1.3.6 отсутствует markAsUncloneable для установленного undici.
- **Fix**: Сервер запущен через node_modules/.bin/bun 1.4.4.
- **Preventive Action**: Проверять версию исполняемого файла до запуска API. Для ручного запуска использовать Bun проекта.
- **References**: apps/api/server.ts, package.json

### Incident 3 — Режим модулей Jest

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Jest не загрузил зависимости ESM.
- **Root Cause**: Первый запуск без флага VM.
- **Fix**: 29 тестов хранилища и загрузки прошли с --experimental-vm-modules.
- **Preventive Action**: Использовать параметры запуска Jest из конфигурации проекта.
- **References**: libs/modules/file-storage/project.json

### Incident 4 — Подготовка сценария и очистка файлов

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Первая роль нарушила уникальность заголовка. Проверка очистки контрольного файла нашла оставшийся PNG.
- **Root Cause**: Фикстура повторяла название роли и удаляла публичный файл из рабочего каталога Jest, отличного от каталога API.
- **Fix**: Роли получают уникальные названия. Публичный файл удаляется через HTTP API. Оставшийся тестовый PNG идентифицирован по байтам, удалён и проверен запросом с ответом 404.
- **Preventive Action**: Для проверки очистки использовать тот же сервер и путь, что при загрузке.
- **References**: apps/api/specs/scenario/singlepagestartup/issue-489

### Incident 5 — Тестовый аккаунт браузера

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Подготовка Identity через регистрацию вернула 422.
- **Root Cause**: Валидация отклонила формат createdAt и updatedAt.
- **Fix**: Тестовую учётную запись создали административным SDK. Вход проверили через обычную форму.
- **Preventive Action**: Отдельно фиксировать создание тестовых данных и проверенную операцию входа.
- **References**: Host, Browser QA

### Incident 6 — Типы запроса и списка вложений

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Сравнение с исходной версией обнаружило два новых сообщения TypeScript.
- **Root Cause**: У NextRequest другой тип signal. Пустой массив вложений получил тип never[].
- **Fix**: Для запроса взят тип аргумента конструктора, для массива указан IPrivateChatAttachment[].
- **Preventive Action**: Сравнивать диагностику тех же файлов с исходной версией.
- **References**: route.spec.ts, attachments.ts

### Incident 7 — Проверка видимости названий вложений

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Имена могли остаться в кэшируемом списке сообщений или показываться при неоднозначной привязке.
- **Root Cause**: Проверка единственной связи применялась к байтам, а списки отсутствовали в исключениях HTTP-кэша.
- **Fix**: Проверка привязки общая для описаний и байтов. Лента, ветка и индекс исключены из общего кэша. Добавлены тесты и проверка no-store через HTTP.
- **Preventive Action**: Проверять отдельно заголовки, списки, прямое чтение и отзыв доступа.
- **References**: attachments.ts, http-cache-exclude-routes.ts, find.ts

### Incident 8 — Ошибки исходной ветки

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Пять тестов RBAC, 14 диагностик TypeScript и пять ошибок направления зависимостей.
- **Root Cause**: Нет трёх связей Admin в снимках, не проходят две проверки Telegram. В CRM две ошибки типов UUID, в customer-work десять ошибок библиотек ES и две проверки undefined. Импорты Billing и RBAC Execution относятся к другим сущностям.
- **Fix**: Воспроизведены результаты Jest и TypeScript из исходных файлов Git. Проверены пути импортов. Не меняли исходные данные или посторонние модули.
- **Preventive Action**: Сравнивать одинаковые тесты и файлы с базовым коммитом до вывода о регрессии.
- **References**: beba6ef531

## Reusable Learnings

- Для проверки отзыва прав на видео нужен новый запрос Range. Перемотка внутри буфера не обращается к серверу.
- Индекс вложений и списки сообщений требуют той же проверки доступа к имени файла, что и HEAD.
- Отправка записи во внешний сервис расшифровки требует отдельного решения проекта.
