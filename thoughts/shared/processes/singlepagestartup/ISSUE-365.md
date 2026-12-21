---
issue_number: 365
issue_title: "Завершить разделение Controller и Service на singlepage/startup и проверять структуру из #108"
repository: singlepagestartup
created_at: 2026-12-20T13:03:45Z
last_updated: 2026-12-21T00:52:00Z
status: active
current_phase: complete
---

# Process Log: ISSUE-365 - Завершить разделение Controller и Service на singlepage/startup и проверять структуру из #108

## Purpose

История этапов задачи, препятствий и результатов проверок.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: completed
- Current phase: complete
- Next step: повторное ревью [PR #551](https://github.com/singlepagestartup/singlepagestartup/pull/551) владельцем. До обновления установки нужно сверить получателей доступа к прежним чатам и файлам.

## Phase Notes

### Create

- Summary: задача открыта в GitHub 2026-10-05.
- Outputs: [#365](https://github.com/singlepagestartup/singlepagestartup/issues/365).
- Notes: исходные требования из #108, Blog Article вынесен в #364.

### Research

- Summary: локальное исследование готово на `bd72383cf3e85f403afd0e46a671fc36760a5480` (чистый при старте HEAD, совпадает с `main`). Три независимые части исследованы проектными субагентами на `gpt-6.2-sol/xhigh`. Подтверждены готовые слои всех 213 Service и 52 плоских Controller, из них один относится к #364. Изучены актуальные шаблоны, DI, тесты, взаимосвязь с Admin V2 и применимость downstream overrides.
- Outputs: [снимок ticket](../../tickets/singlepagestartup/ISSUE-365.md), [исследование с инвентарём и черновиком комментария](../../research/singlepagestartup/ISSUE-365.md).
- Дополнение (2026-12-20): после проверки Blog Article оператор подтвердил архитектурный принцип и расширил исследование на Repository, Configuration, App и остальные части проекта. На той же ревизии проверены все 217 каталогов сущностей (213 действующих, четыре прежние relations с историей миграций), вложенные Service/Controller, DB, SDK, UI/Markdown, модульные и прикладные точки расширения. Обнаружен 691 основной класс без слоёв (52 Controller, 213 Repository, 213 Configuration, 213 App) и 290 вложенных файлов Singlepage без соответствующего Startup. [Расширенный инвентарь](../../research/singlepagestartup/ISSUE-365-inheritance-inventory.md) содержит полный перечень и различает отсутствие слоёв, имеющийся другой механизм наследования и отсутствие пакета. Основное исследование дополнено, черновик комментария актуализирован. Изучены новые расхождения шаблонов генератора, Markdown/component registries и Studio inventory.
- Уточнение архитектурной границы (2026-12-20): оператор подтвердил необходимость слоёв Drizzle fields и SDK client/server, предложил наследовать только список variants SDK Model, попросил проверить смысл разделения App, Configuration и Repository. Три субагента и независимая статическая проверка подтвердили рекомендацию сохранить эти 639 классов едиными по умолчанию. Generic Repository и публичные типы SDK уже получают effective-таблицу и схемы полей. Среди 213 SDK Model найдено 170 массивов variants (87 readonly, 83 mutable) и 43 специализированных контракта без массива. Проверены 205 физических variant-колонок (все PostgreSQL text) и восемь сущностей без колонки. Отдельно выявлена необходимость адаптации Markdown scanner/generator совместно с новым public reexport и проектным layer ownership. Вердикт и пример структуры SDK Model сохранены в [разделе 9 исследования](../../research/singlepagestartup/ISSUE-365.md#9-уточнение-границ-наследования-app-configuration-repository-и-sdk-model), исключения — в [разделе 9 инвентаря](../../research/singlepagestartup/ISSUE-365-inheritance-inventory.md#9-детализация-sdk-model-variants-и-drizzle-variant). Владелец подтвердил вердикт и поручил перейти к планированию. Согласованный объём и критерии приёмки записаны в [карточке задачи](../../tickets/singlepagestartup/ISSUE-365.md#согласованный-объём-365).
- Notes: входной статус `Research Needed` подтверждён родительской сессией через штатный helper. Переход на `Research in Progress` в данном checkout не состоялся. Обязательный комментарий сохранён в виде черновика по указанию владельца. Поэтому переход на `Research in Review` и статус Research completed ещё не наступили.
- Checks: 4/4 code placement unit tests; проверка дерева code placement и audit-controller-read-self-http завершились с кодом 0. Dependency scanner остановился до анализа из-за отсутствия TypeScript. При расширенном аудите Python LLM startup catalog test прошёл (2/2); статический инвентарь проверен по текущему Git tree. Исходные файлы и база не менялись.

### Plan

- Локальный план. Согласованный порядок использует базовую ревизию `bd72383cf3` для сравнения схемы, публичных импортов и поведения. Граница с #364 относится к корневому Controller Blog Article.
  1. Генераторы модели и связи, распознавание старого и нового экспорта вариантов, smoke на сгенерированных пакетах.
  2. Controller и Service. Проверить сначала CRM Step и Knowledge Chunk/Source через bootstrap и HTTP, затем остальные корневые Controller в #365 и пути вызова вложенных проектных операций. Сравнить пять наборов действий Admin V2.
  3. Поля Drizzle. Перенести 137 наборов полей и показать идентичность схем относительно базы. На тестовом проектном поле проверить Repository, Zod и Consistency.
  4. SDK Client/Server и списки вариантов SDK Model. Сохранить публичные импорты, типы, порядок, специализированные операции и явную политику Markdown. Проверить Admin и MCP.
  5. Совместимость с обновлением. Проверить унаследованное поведение и собственные Startup-правки на тестовом примере дочернего проекта, включая повторную синхронизацию, прежние значения и миграции. Записать применимость, действия и проверку для дочерних проектов.
- Владелец подтвердил все пять этапов после получения вопроса о порядке. [Подробный локальный план для ревью](../../plans/singlepagestartup/ISSUE-365.md) содержит критерии для каждого этапа, проверку генераторов, миграций и переноса собственных правок дочернего проекта. Три проектных субагента сверили по исходникам тесты и команды Nx. Команды указаны для последующего исполнения.
- На момент локального планирования задача имела статус Research Needed. Публикации и последующие переходы отражены в разделе Implement ниже.
- Черновик привязки плана к issue: Implementation plan: `thoughts/shared/plans/singlepagestartup/ISSUE-365.md`. Этапы охватывают генераторы модели и связи, backend и DI, поля Drizzle, публичные SDK и проверку обновления дочернего проекта.

### Implement

После ревью владелец уточнил границы доступа для публикаций, подписок, товаров и переписки. Для доработки ветки `0eb9155bc4` задача возвращена из Code Review в In Dev. Статус подтверждён повторным чтением. [Дополнение к плану](../../plans/singlepagestartup/ISSUE-365.md#6-точечные-разрешения-после-ревью) описывает операции и проверки.

- Summary: владелец согласовал план, публикацию исследования и штатные переходы. GitHub подтвердил переходы от `Research Needed` через ревью исследования, планирование, ревью плана и `Ready for Dev` до `In Dev`. Публикации перечитаны. Комментариев с новыми требованиями не было.
- Публикации: [исследование](https://github.com/singlepagestartup/singlepagestartup/issues/365#issuecomment-7891574834), [инвентарь](https://github.com/singlepagestartup/singlepagestartup/issues/365#issuecomment-7891576772), [согласованный план](https://github.com/singlepagestartup/singlepagestartup/issues/365#issuecomment-7891590717).
- Этап 1 проверен штатным Nx/Jest (303/303), отдельной компиляцией и повторной генерацией на диске (18 ручных файлов сохранены, третий прогон без разницы). Владелец предоставил настройки основного проекта для последующих интеграционных проверок. Соединение проверено без изменений базы.
- Этапы и результаты проверок — [ход реализации](../../handoffs/singlepagestartup/ISSUE-365-progress.md).

- Backend. Проверены 51 перенесённый Controller, HTTP для CRM Step и Knowledge Chunk/Source, прежние действия Admin V2 и роли пользователя и администратора. Общий тест checkout воспроизводит одно и то же расхождение на исходной и рабочей ревизии. 137 наборов полей перенесены. Снимки 213 Drizzle-схем и покрытие Consistency проверены. [Подробности проверки](../../handoffs/singlepagestartup/ISSUE-365-progress.md)

- Drizzle и SDK. Все 137 целей repository-generate дали нулевую DDL. 48 Client, 31 Server и 170 списков вариантов сохранили свои публичные контракты. В Chromium проверены проектная опция формы и запрос хука Wallet.

- Перенос downstream и итог. Проверены публичные импорты, перенос собственных методов из плоского файла в Startup и повторная генерация. Успешны проверка в Chromium и 149 тестов MCP. Репозиторные отклонения и результаты их сверки с базой приведены в [итоговом журнале](../../handoffs/singlepagestartup/ISSUE-365-progress.md). Перед открытием PR повторены структурная проверка и тесты каталога Admin. Отдельный запуск теста checkout воспроизвёл прежнее расхождение `held`/`released`. Штатная передача PR на ревью подтвердила новый статус `Code Review`. [Описание PR](../../prs/551_description.md) · [Запись в задаче](https://github.com/singlepagestartup/singlepagestartup/issues/365#issuecomment-7893030586)

- После комментариев к PR #551 оператор подтвердил полный CRUD для администратора, включая исправление проведённых связей Billing. Задача вернулась в разработку. Добавлены проверки фактических HTTP-маршрутов, публичных методов SDK и изменения записи из Admin V2. [Результаты повторной проверки](../../handoffs/singlepagestartup/ISSUE-365-progress.md#исправления-после-ревью-pr-551) После объединения с main (`7948db7c97`) штатная команда повторно подтвердила `Code Review`.

Повторная проверка от 21 декабря охватила 213 сущностей и 426 SDK. На API текущей ветки прошли все восемь сценариев #489 и #502. Отдельно прошли семь проверок переписки и 14 проверок публикаций, файлов и точечных прав. Предварительный отчёт по прежним данным собран без выдачи прав. [Проверки и ограничения](../../handoffs/singlepagestartup/ISSUE-365-progress.md#проверка-доступа-после-ревью-21-декабря)

## Incident Log

<!-- incident-count: 6 -->

### Incident 6 — Регистрация CRUD не подтверждает доступ к конкретной записи

- Occurrences: 1
- Stage: повторное ревью.
- Symptom: для пяти моделей карточка указывала другой путь, чем таблица. В наборе RBAC упали 13 проверок старого контракта.
- Root cause: прежний административный список читал строки целиком по одному разрешению. Обычный список загружает подробности по ID с отдельными проверками.
- Fix: карточки и таблицы запрашивают метаданные через стандартный SDK и читают записи по ID. Проверка ролей для нескольких записей использует то же условие SQL, что и обычный CRUD.
- Verification: в Chromium проверены маршруты карточек и таблиц. На API проверены обычное чтение, отказ соседнему аккаунту, отзыв прав, скрытие данных провайдера и доступ к проведённой связи Billing.

### Incident 1 — Отсутствует конфигурация GitHub Project в checkout

- **Phase**: Research, проверка входа в Plan
- **Occurrences**: 3
- **Symptom**: `get_issue_status.sh 365` при входе в планирование также остановился до запроса к GitHub. Ранее `load_config.sh` и `update_issue_status.sh 365 "Research in Progress"` завершились с кодом 1 до обращения к доске.
- **Root Cause**: в выделенном checkout отсутствуют `.agents/.env` и резервный `.claude/.env`.
- **Fix**: namespace и полный repository определены штатными `get_repo_name.sh` и `get_repo_full_name.sh`. Ticket прочитан с явным `--repo singlepagestartup/singlepagestartup`. Локальное исследование проведено с подтверждённым входным статусом. Для планирования требуются `Ready for Plan` или `Plan in Progress`.
- **Preventive Action**: сверить статус и завершить переходы из сессии с настроенным штатным helper. Публикация черновиков требует разрешения владельца.
- **Разрешение при реализации**: по членству #365 в GitHub Project установлены его организация и номер. В локальную конфигурацию внесены четыре поля маршрутизации, без копирования файлов или учётных данных. Штатный helper подтвердил `Research Needed`, затем каждый переход вплоть до `In Dev`.
- **References**: `.claude/helpers/load_config.sh`, `.claude/helpers/update_issue_status.sh`, `.agents/contracts/engineering/repository-context.md`.

### Incident 2 — Описание #365 и предыдущий инвентарь устарели

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: исходный ticket сообщает об отсутствии Service Singlepage/Startup у трёх моделей. Триаж от 18 декабря сообщает о 212 сущностях.
- **Root Cause**: коммит `6e8bf49992` разделил оставшиеся девять Service, а `63586ee81178c206dafae0d6e9a3047bd8bd3384` добавил новую слоистую relation Host.
- **Fix**: сверены опубликованное описание, исходное дерево `199b62537d2416694c74763bced51e28a9c219ea`, история Git и текущее дерево `bd72383cf3`. В исследовании записаны актуальные 213 Service и 52 плоских Controller из 213.
- **Preventive Action**: перед планированием сверить факты по текущему коду и использовать инвентарь с точно указанной ревизией.
- **References**: `thoughts/shared/research/singlepagestartup/2026-12-18-issue-triage.md:89-93`, `thoughts/shared/prs/343_description.md:14-18`, [исследование #365](../../research/singlepagestartup/ISSUE-365.md).

### Incident 3 — Runtime и generator smoke недоступны в checkout

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: `npm run check:module-dependencies` завершился с кодом 1 до начала анализа. Node выдал `ERR_MODULE_NOT_FOUND` при импорте TypeScript.
- **Root Cause**: отсутствует `node_modules`; установленные Node 24.11.0 и Bun 1.3.6 не соответствуют текущим требованиям репозитория.
- **Fix**: выполнены доступные проверки дерева и code placement без зависимостей. Изучено покрытие существующих тестов, результаты старого прогона отделены по ревизии.
- **Preventive Action**: перед последующей runtime-верификацией подготовить штатно настроенный checkout и выполнить проверки в рамках согласованной задачи.
- **References**: `package.json:140,313-315`, `tools/agents/module-dependencies.mjs:4`, [исследование #365, раздел 7](../../research/singlepagestartup/ISSUE-365.md#7-состояние-тестов-затронутых-моделей).

### Incident 4 — Коллизия сокращённых имён FK

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: PostgreSQL отклонил INSERT в сгенерированную связь. Оба свойства Drizzle указывали на одну физическую колонку.
- **Root Cause**: две разные модели с одинаковыми первой и последней буквами получили одно сокращённое имя FK.
- **Fix**: для новых связей генератор проверяет оба SQL-имени и лимит PostgreSQL. Реальная миграция, POST и PATCH проверяют оба конца, ранее сгенерированные таблицы сохраняют свою схему.
- **References**: [Правило именования](../../../../tools/plugins/sps-generator-plugin/src/coder/utils/get-relation-model-names/index.ts), [сценарий с БД](../../../../apps/api/specs/integration/startup-fields.integration.spec.ts).

### Incident 5 — Bun вернул справку для тестовой команды миграции

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: код возврата 0 при отсутствии таблицы временной модели.
- **Root Cause**: тест добавлял флаги перед подкомандой run. В таком порядке Bun печатал справку.
- **Fix**: тест передаёт флаги после run, проверяет базу в процессе миграции и считывает таблицу, журнал и регистрацию Consistency после команды.

## Reusable Learnings

- Штатные helpers определения repository работают с `origin` без локального файла GitHub Project. Для чтения статуса и его изменения требуется рабочая конфигурация проекта.
- Проверка code placement не обнаруживает пропущенные слои Controller, а audit-controller-read-self-http не рассматривает плоский `controller.ts`. При общем аудите #108 учитывать оба формата.
- `tools/runtime/admin-relation-catalog.ts:578-665` распознаёт CRUD у relation по местоположению Controller. Перемещение файла может изменить generated bindings и доступные в UI действия даже при сохранении REST-маршрутов.
- Корневой Startup Service/Controller и отдельные наследуемые операции следует проверять раздельно, включая эффективные импорты и прямое создание классов.
- Отсутствие пакета и отсутствие Singlepage/Startup в существующем пакете дают разные результаты инвентаризации. Для схемы полей проверяется использование effective fields самой Drizzle Table.
- При вынесении SDK Model variants в свой пакет проверять публичный реэкспорт, исходную типизацию и Markdown scanner, который пока требует прямого объявления exported const в корневом index.ts. Новые ключи списка не заменяют проверки DTO/SQL и явную Markdown policy.
