---
issue_number: 481
issue_title: "Согласовать основную область страницы между Layout и виджетами"
repository: singlepagestartup
created_at: 2026-12-12T00:27:44Z
last_updated: 2026-12-22T20:17:33Z
status: active
current_phase: complete
---

# Process Log: ISSUE-481 - Согласовать основную область страницы между Layout и виджетами

## Purpose

На главной из #478 отсутствует main. Варианты справки и некоторые экраны кабинета уже создают собственную основную область.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: completed
- Current phase: complete
- Next step: code review / merge [PR #555](https://github.com/singlepagestartup/singlepagestartup/pull/555)

## Phase Notes

### Create

- Summary: Выделено из #478 по решению владельца.
- Outputs: `thoughts/shared/tickets/singlepage/ISSUE-481.md`, [GitHub #481](https://github.com/singlepagestartup/singlepagestartup/issues/481).
- Notes: В текущую реализацию #478 не входит.

### Research

- Summary: Исследование на `bd72383cf3e85f403afd0e46a671fc36760a5480` (detached HEAD, локальная `main`) готово. Подтверждена композиция Page/Layout, четыре действующих Widget с `main`, условия их отображения и расхождение сохранённых вариантов справки с production-реестрами. Сопоставлены Studio и Startup.
- Outputs: `thoughts/shared/research/singlepage/ISSUE-481.md`, расширенный отчёт `thoughts/shared/research/singlepage/ISSUE-481-frontend-audit.md`, полный список `thoughts/shared/research/singlepage/ISSUE-481-frontend-audit.tsv`, список имён SDK `thoughts/shared/research/singlepage/ISSUE-481-frontend-sdk-imports.tsv`.
- Notes: Входной статус `Research Needed` подтверждён оркестратором штатным helper. Переход `Research in Progress` выполнен штатным helper и подтверждён повторным чтением статуса. Три независимых исследования выполнены проектными ролями codebase-analyzer, codebase-pattern-finder, codebase-locator на `gpt-6.2-sol/xhigh` в выделенном checkout. Код, данные и зависимые проекты не изменялись. Текущих замеров браузера, accessibility tree и Lighthouse нет. До расширения области внешний комментарий оставался черновиком.
- Уточнение от владельца (20 декабря 2026 года): продукт AI Chat больше не актуален и подлежит удалению. Его продуктовые маршруты исключены из целевой проверки #481. Объём удаления, включая использование общих компонентов другими страницами, требует отдельного исследования. Предложенная композиция обычной Page — один `main` в центральном слоте Host Layout, независимо от количества вложенных Widgets; разметка Widgets соответствует их собственному смыслу. Исключения для нескольких Layout и отдельных точек входа остаются предметом исследования.
- Расширение задачи: аудит всех frontend-компонентов, включая существующие file roles, SDK readers, ClientComponent, реестры, генераторы и Code Review. Независимые исследования Widget, остальных моделей/связей и Studio/Host/контрактов объединены с AST-инвентаризацией TypeScript 6.0.3. Проверено 185 production пакетов, 2 097 локальных зарегистрированных директорий, 457 Studio-вариантов. 299 `Component.tsx` содержат клиентскую директиву и 315 передают полный props в клиентский view. Функции штатных проверок SDK imports и зависимостей вызваны из временной копии с явным workspace root; проверено 4 474 несоответствия имён SDK и пять прежних backend нарушений зависимостей, frontend нарушений зависимостей не найдено. Nx graph, runtime-тесты и браузер не запускались. Владелец разрешил публикацию результата и штатный workflow.

#### Опубликованный комментарий

[GitHub research comment](https://github.com/singlepagestartup/singlepagestartup/issues/481#issuecomment-7890746953). Статус `Research in Review` выставлен штатным helper и подтверждён повторным чтением.

```markdown
Research complete: `thoughts/shared/research/singlepage/ISSUE-481.md`

Дополнительное исследование: `thoughts/shared/research/singlepage/ISSUE-481-frontend-audit.md`. Полные списки: `ISSUE-481-frontend-audit.tsv` и `ISSUE-481-frontend-sdk-imports.tsv` в том же каталоге.

Основные результаты на `bd72383cf3`:

- Центральный слот Host Layout должен создавать один `main` для всех Page Widgets. Четыре текущих Widget самостоятельно выводят `main`, поэтому требуют согласованного изменения в `section`. Общая навигация и подвал располагаются вне центрального слота.
- Проверены 185 пакетов моделей и связей, 2 097 локальных зарегистрированных frontend-вариантов и 457 Studio-вариантов. Выявлены 299 `Component.tsx` с клиентской директивой и 315 мест передачи полного props в клиентский view; перечень фиксирует конкретные файлы, дополнительно выявленные отклонения и допустимые исключения.
- Действующий контракт уже устанавливает структуру index → shared/local readers и Provider → Component → ClientComponent. Требуется исправить генератор, существующие реализации и дополнить Code Review явным условием семантики документа.
- Social Widget default ошибочно подключает Blog SDK. Серверный вариант `OrdersToProducts/amount` возвращает `10`, хотя клиент вычисляет сумму. Также обнаружены расхождения selectable variants, сохранённых ключей Widget и проверки собственных ключей effective registry.
- Продукт AI Chat исключён из актуального направления. Аудит сохраняет сообщения о старых записях и охватывает общие компоненты, которые используются на поддерживаемых страницах.
- Исследование статическое. Проверки полного DOM, клавиатуры, accessibility tree, Lighthouse, SDK runtime, typecheck и build будут предметом утверждённого плана.

Исследование готово к проверке. После согласования объёма — составление плана и реализация в одном issue #481.
```

### Plan

- Summary: Расширенный объём утверждён владельцем. План из семи этапов охватывает семантику Page/Layout/Widgets, структуру вариантов, shared readers, генератор, 178 межсущностных SDK-импортов, конкретные дефекты, Studio и проверку downstream.
- Outputs: `thoughts/shared/plans/singlepage/ISSUE-481.md`, [GitHub plan comment](https://github.com/singlepagestartup/singlepagestartup/issues/481#issuecomment-7891717093).
- Notes: Штатным helper подтверждён `Ready for Plan`, затем выполнен и подтверждён переход в `Plan in Progress`. Владелец утвердил семь этапов плана. Page сохраняет возможность подключить несколько Layout, например дополнительную верхнюю панель. В исключительной композиции администратор отвечает за единственный `main`; автоматический выбор, ошибка конфигурации и ограничения числа Layout не предусмотрены. При нескольких стандартных Layout сохраняется действующая диспетчеризация, включая ответ в DOM. Локализованный fallback 404 имеет собственный основной контейнер.
- Уточнение от владельца: у варианта допустимы дополнительные локальные вспомогательные представления, ресурсы и расчёты, необходимые для компактности `Component.tsx` и `ClientComponent.tsx`. Такие части должны оставаться специфичными данному варианту. При представлении существующей бизнес-модели или связи используются её публичный компонент и owning SDK. Состав и роли файлов уточнены в `ISSUE-481-frontend-audit.md`.
- Проверка плана: 7 этапов, 21 проверяемый пункт, локальные ссылки разрешаются. Полный план опубликован комментарием #481 и статус `Plan in Review` выставлен штатным helper, подтверждён повторным чтением. Повторный запуск `checkSdkImports` по всему репозиторию зафиксировал 4 580 исходных позиций, из них 4 474 frontend и 106 вне frontend scope. Production-код, данные, миграции не изменялись. Тесты реализации, сборка и browser verification запланированы на этап исполнения.
- Ревизия плана 20 декабря 2026 года: владелец уточнил, что naming относится только к использованию SDK другой модели/связи. Собственные aliases в backend и frontend, в том числе `api`, `clientApi`, `serverApi` стандартных shared bindings, сохраняются. Штатный статус возвращён в `Plan in Progress`. Предпросмотр обновлённого AST-check отфильтровал 4 402 ложных для целевого правила срабатывания. Осталось 178 позиций (87 frontend, 91 backend и другие callers), включая две неправильные SDK-привязки Social Widget. Обновлены план, исследование, `ISSUE-481-frontend-sdk-imports.tsv` и полный `ISSUE-481-cross-entity-sdk-imports.tsv`. Предусмотрено исправление правил Code Review и checker на этапе реализации. Собственные aliases не подлежат массовому переименованию.
- Опубликовано [уточнение плана](https://github.com/singlepagestartup/singlepagestartup/issues/481#issuecomment-7892822530), локальный commit документов `885949603c36bbcbd9854242028c95dda9e7e877`. Статус `Plan in Review` выставлен и прочитан штатными helper. Staged docs diff, форматы TSV, локальные ссылки и downstream trailer проверены; runtime-исходники и тесты не изменялись.

### Implement

- 22 декабря. После рецензии владелец подтвердил шаблоны Admin V2 и строгие имена SDK из main. Для #481 действуют удаление продуктового интерфейса AI Chat, перенос содержательных блоков в content-default и проверка основной области в инструкциях разработки и ревью. Текущий статус In Dev подтверждён штатным helper. Рабочая база — локальная sps-lite-7.

- Summary: Все семь этапов реализованы. Layout создаёт центральный `main`; Widget сохраняет собственную семантику. Разделены интерактивные представления и readers, приведены реестры, генератор и SDK aliases. Удалён неиспользуемый блок `content-project-context` вместе с 22 принадлежащими ему записями. Две действующие карточки получили существующие ключи, scoped dump/seed и readback выполнены.
- Outputs: `thoughts/shared/handoffs/singlepage/ISSUE-481-progress.md`, `thoughts/shared/research/singlepage/ISSUE-481-read-closure.tsv`, обновлённый план, исходный код и тесты.
- Notes: Во время реализации подтверждён статус `In Dev`. Chromium 5/5 authentication/landmarks, 1/1 wallet deposit и 1/1 admin order table, Storybook build и 14 stories успешно. Lighthouse на главной RU/EN 100/100; сравнение с исходным тегом Layout — 98/100, отсутствует main audit. Текущее содержимое Layout восстановлено. Все 17 из 18 интеграционных сбоев восстановлены в последовательных прогонах; последний сбой checkout подтверждён в исходном коде. Пять прежних backend dependency findings и 11 дублированных правил Studio подтверждены baseline. Финальные Host/API typechecks и production Host build успешно завершены; публикация выполнена после повторной проверки объединённой ревизии.

- Интеграция актуального main: После сборки исходной ревизии в `origin/main` вошёл #196 (`7948db7c97`, PR #553). Коммиты #481 перенесены на новую базу без пяти несвязанных документов из локального main. Разрешены 85 пересечений, объединены метаданные редактируемых записей, административные readers и разделённые ClientComponent. Проверены все конфликтные изменения и автоматически объединённые пересечения. Общие аудиты: frontend — 12 617 источников, 2 590 вариантов, 0 нарушений и кандидатов на трассировку; record attributes — 7 254 файла, 1 239 размеченных элементов, 1 734 admin bindings, 0 нарушений; SDK — 25 686 источников, 0 нарушений. Проверка размещения, 35 engineering tool tests, typecheck Host/API/Studio, 44 Host tests, 26 shared editor tests, 89 RBAC tests, 8 generator tests и 102 Studio/Framework tests прошли.
- Ограничение повторной проверки: Повтор DB-backed сценария #196 с собственным API остановлен проверкой Consistency на `public.sps_f_s_file`. Read-only диагностика подключённой БД `sps-lite-7` показала дополнительное зарегистрированное поле `title` у модели File из параллельной работы, отсутствующее в схеме текущего `origin/main`. API на порту 4000 работает, но стандартный scenario helper отказался от его использования, поскольку `/api/http-cache/clear` возвращает 404. Регистрация, общая БД и чужие процессы оставлены без изменений. Это ограничивает повтор DB-backed проверок после rebase. Успешные браузерные результаты исходной реализации зафиксированы отдельно.

- Итоговая проверка объединённого кода: После переноса на актуальный `origin/main` повторные Host production build (3m39s, Webpack 86s, TypeScript 2.1min, 8/8 static pages), Storybook production build (17s) и ESLint на 231 пересекающемся исходнике завершились успешно. Отдельная браузерная проверка собранного Host на 3100 с доступным dev API на 4000 прошла (24 assertions): RU mobile и EN desktop имеют ровно один `main`, `data-sps-page`, фактический ID Layout совпадает с записью owning SDK, отсутствуют вложенные main, 404 имеет собственный landmark. Новых тестовых Subject по наблюдаемым ответам сессии не создано. Все семь браузерных сценариев #481 ранее прошли с парой Host/API исходной реализации. Повтор DB-backed сценария #196 с собственным API остаётся заблокирован расхождением локальной регистрации File.

- Итоговая публикация: [PR #555](https://github.com/singlepagestartup/singlepagestartup/pull/555), код `fd077e42f316092e8a06a47c6ab6067b3497835d` на базе `7948db7c97`, PR открыт и готов к ревью. [Комментарий о передаче](https://github.com/singlepagestartup/singlepagestartup/issues/481#issuecomment-7896255301) опубликован штатным helper; статус `Code Review` прочитан после обновления. Известные ограничения проверок приведены в `thoughts/shared/prs/singlepage/555_description.md`.

- Обновление от 22 декабря 2026 года: объединены `main` на `d188de120b` (119 конфликтующих файлов) и `008af45438` (#267, шесть перемещённых файлов исследования). Scoped Admin V2 таблицы используют добавленный в #365 CRUD, standalone-режим сохраняет прежнюю фильтрацию и представление #481. Артефакты этой задачи перенесены в слой `singlepage`. Аудиты структуры (13 143 файла, 2 670 вариантов) и record attributes (7 538 файлов) прошли без нарушений. Проверены 24 engineering tool tests, 14 Studio tests, 13 admin catalog tests, 18 Host tests, 8 RBAC tests, 5 Ecommerce tests и 20 generator tests. После `npm install` версии всех прямых зависимостей совпали с lockfile, повторные проверки типов API и Studio прошли. Сборка Host завершилась за 5m13s с 8/8 статическими страницами, Storybook за 13.4s. Дополнительно прошли 20 тестов нового механизма путей thoughts. Проверка SDK выявила одну унаследованную позицию `serverApi` в SDK Store, идентичную `main`. Проверка module dependencies сообщает четыре унаследованных нарушения и четыре цикла, включая зависимость `middlewares` от RBAC и Agent, которая уже присутствует в `main`.

### Итог рецензии от 22 декабря 2026 года

- База `008af45438`. Сохранены входы Admin V2 из main. Контракт, роль frontend-разработчика, этап реализации и Code Review требуют проверять готовую страницу с несколькими виджетами. Стандартный Layout выводит один `main`. Навигация и подвал остаются снаружи. Владелец дополнительного Layout определяет семантику своих слотов. Форма и таблица Admin V2 могут настраивать общий компонент из клиентского `index.tsx`. Для обычного варианта вход связывает SDK и shared reader. Специализированное получение и преобразование данных выполняют readers. Файл `interface.ts` задаёт тип результата.
- Убран продуктовый интерфейс AI Chat из Host, Studio, реестров, Markdown и списков SDK. Сохранены обычная переписка, история покупок, настройки, вложения, старые пользовательские записи и исходные материалы. Для части ссылок на демо выбран действующий каталог услуг. У Store собственный одиночный SDK импортируется как `api`, публичный экспорт и клиентский адрес сохранены.
- Через SDK проверены исходные записи и каскадные связи. Четыре Website Builder Widget перенесены в `content-default`, семь Feature в `card`. Общие формы остаются функциональными. Страница обработки материалов сохранила ID и `noindex`, регистрация ведёт на `/materials-processing`. Восемь прежних Page, 32 их связи и одна привязка экрана проектов удалены из подключённой dev-базы. Повторный запрос подтвердил 99 обновлений и 41 удаление. В репозитории изменены 100 снимков и сняты 33. Восемь дополнительных связей локализованных метаданных существовали только в базе. Демотовар отсутствовал в dev-базе, его текст обновлён отдельно с сохранением ID снимка. Временная запись удалена и проверена. Стандартный цикл dump, seed и повторного dump для четырёх блоков дал идентичный результат.
- Пройдены `check:frontend-components` (12 881 файл, 2 602 каталога), `check:record-attributes` (7 409 файлов), `check:sdk-imports` (27 875 файлов), `check:framework-startup`, `check:backend-inheritance` с отметкой #364, проверка размещения, 13 тестов каталога Admin V2 и ESLint на 363 путях. В повторной выборке прошли 253 теста Jest, 36 тестов модулей Studio, 165 проверок дизайн-системы и презентаций, 133 проверки Workspace и его валидатор.
- Сборка Host с проверкой TypeScript заняла 5 минут 2 секунды. Проверки типов API и Studio и сборка Storybook прошли. В Chromium проверены 14 историй Storybook. На собранном Host с локальным API прошли 153 проверки на RU 390 px и EN 1440 px. Проверены главная, модули, каталог услуг, магазин, блог, «О проекте», вход, восстановление, регистрация, переход к обработке материалов и 404. Главная содержит 10 секций виджетов и один `main`. Проверены ID Layout, отсутствие старых ссылок и названия в видимой части, а также 404 на трёх прежних адресах. Временные посетители удалены.
- Остались четыре цикла Nx и четыре нарушения зависимостей в прежних backend-файлах Billing и RBAC. Общая `studio:validate` останавливается на редакторской инструкции в `.codex/skills/tester/SKILL.md`, совпадающем с main. Отдельная проверка повторов находит 11 прежних дубликатов. Полные интеграционные сценарии и Lighthouse повторно на этой ревизии не запускались. Результаты ранних запусков указаны выше.

## Incident Log

<!-- incident-count: 18 -->

### Incident 1 — Конфигурация и доступ к GitHub Project из выделенного checkout

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: `get_issue_status.sh 481` в checkout остановился из-за отсутствия `.agents/.env`; первый вызов из основного checkout вернул ошибку подключения, следующий — `GraphQL: API rate limit exceeded`.
- **Root Cause**: Gitignored конфигурация не входит в выделенный checkout. В момент запроса штатная загрузка списка Project #2 также завершилась ошибкой сети/GraphQL.
- **Fix**: Входной статус подтверждён успешным чтением оркестратора. После восстановления доступа штатный `update_issue_status.sh 481 "Research in Progress"` из основного каталога завершился успешно, `get_issue_status.sh 481` вернул `Research in Progress`. Конфигурация и секреты не копировались, чужой checkout не изменялся.
- **Preventive Action**: При отсутствии `.agents/.env` использовать разрешённый штатный helper настроенного каталога только для Project операций. Фактическое исследование и записи вести в выделенном checkout; подтверждать переход отдельным чтением.
- **References**: `.agents/contracts/engineering/repository-context.md`, `.claude/helpers/load_config.sh`, `.claude/helpers/get_issue_status.sh`, `.claude/helpers/update_issue_status.sh`.

### Incident 2 — Справка сохранена под прежними именами вариантов

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: Историческое описание указывает на собственный `main` у справки, но исходный граф `/ai-chat/help` ведёт к снятым именам.
- **Root Cause**: Локальные JSON-снимки и текущие registries имеют разные наборы ключей. На неизвестном ключе public Widget dispatcher возвращает пустой Fragment.
- **Fix**: Сопоставлены Page, Host placements, точная связь RBAC → Website Builder, сохранённый navbar, эффективные реестры и документированные переходы имён. В исследовании наличие `main` у нового help-варианта отделено от результата старого графа. Снимки не изменялись.
- **Preventive Action**: До проверки маршрута прочитать действительные значения записей и соответствующие Startup-реестры. Проверять итоговую композицию после разрешения связей и сессии.
- **References**: `libs/modules/rbac/models/widget/README.md:80–93`, `libs/modules/website-builder/models/widget/README.md:150–162`, `thoughts/shared/research/singlepage/ISSUE-481.md`, раздел 4.

### Incident 3 — Повторный аудит frontend без локальных зависимостей

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: В выделенной директории отсутствует `node_modules`, упомянутый в #478 локальный AST-скрипт не входит в Git, штатный SDK import checker не может импортировать TypeScript.
- **Root Cause**: Предыдущий временный артефакт и установленные зависимости принадлежат другой рабочей среде.
- **Fix**: `npm pack --offline typescript@6.0.3` доставил из npm cache один AST parser во временный каталог. Независимые AST-проверки выполнены на исходниках текущего checkout. Экспортируемые функции `checkSdkImports` и `checkModuleDependencies` штатных скриптов проверены с явным workspace root через временную копию. Сводные списки сохранены в Git-visible research paths. Полные проверки приложения, включая Nx project graph, остаются открытыми.
- **Preventive Action**: При последующем исполнении вынести повторяемую проверку file roles в существующий набор `tools/agents`, учесть допустимые исключения и сохранить измеримый список кандидатов. Устанавливать зависимости для реализации и тестирования штатно в текущем рабочем каталоге.
- **References**: `thoughts/shared/research/singlepagestartup/ISSUE-478-frontend-audit.md:81–114`, `tools/agents/sdk-imports.mjs`, `tools/agents/module-dependencies.mjs`, `thoughts/shared/research/singlepage/ISSUE-481-frontend-audit.md`.

### Incident 4 — Собственный SDK ошибочно вошёл в очередь переименования

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: Исходный checker требует `layoutClientApi`/`layoutServerApi` от стандартного Host Layout, хотя его SDK принадлежит самому Layout.
- **Root Cause**: Предыдущая формулировка правила и функция `findViolations` определяли допустимое `api` лишь для непарного SDK собственной модели. Собственные model/relation SDK в стандартных шаблонах оказались в общей очереди переименования.
- **Fix**: Область naming согласована как межсущностная. Временный AST-check сопоставляет владельца файла и SDK по модулю, виду model/relation и slug. Пересчитаны и сохранены 178 фактических позиций. План предусматривает корректировку канонического правила, проверяющего и тестов при реализации.
- **Preventive Action**: Проверять import path и точного владельца SDK до анализа имени. Собственный `api`, `clientApi`, `serverApi` разрешены без массового переименования; для чужого SDK сохраняется контекстное имя в backend и frontend. Не маскировать неверный SDK owner переименованием alias.
- **References**: `tools/agents/sdk-imports.mjs:76–110`, `.agents/workflows/engineering/review_pr.md:185–205`, `libs/modules/host/models/layout/frontend/component/src/lib/singlepage/default/index.tsx:1–13`, `thoughts/shared/research/singlepage/ISSUE-481-cross-entity-sdk-imports.tsv`.

### Incident 5 — Bun shim после npm ci

- **Occurrences**: 1
- **Phase**: Phase 1
- **Symptom**: npm 12.2.2 оставил scripts blocked; `node_modules/.bin/bun` не запускался.
- **Root Cause**: Установочный скрипт Bun 1.4.5 не был выполнен автоматически.
- **Fix**: Проверен пакет и запущен его штатный `node node_modules/bun/install.js`; версия 1.4.5 подтверждена. Lockfile не менялся.
- **Preventive Action**: После npm ci проверить используемые runtime binaries до запуска Nx/Studio.

### Incident 6 — Дискриминированные props на границе reader

- **Occurrences**: 1
- **Phase**: Phase 3/7
- **Symptom**: Первый Host tsc: TS2769 в двух ветках admin-v2 form reader после удаления bindings.
- **Root Cause**: Обобщённый Omit потерял связь isServer и onSubmit.
- **Fix**: Явно сформирован typed union по наличию onSubmit в клиентском reader; повторный tsc в работе.
- **Preventive Action**: При отбрасывании SDK bindings сохранять дискриминированный контракт public UI callbacks.

### Incident 7 — Старые ключи Widget возвращены dump

- **Occurrences**: 1
- **Phase**: Phase 6
- **Symptom**: Три старых ключа найдены и в снимках, и в настроенной development DB.
- **Root Cause**: Два card renderer переименованы в 0289b6b867, а content-project-context и его дочерние records удалены в #442, но последующий 48b76d7612 снова выгрузил их.
- **Fix**: Два card записи адресно обновлены через owning SDK; стандартный dump/seed по одной записи и readback успешны. Подготовленный manifest скрытия Page link отменён до apply, потому что Host Widget содержит 9 внешних связей. По просьбе владельца удалены 22 точные записи, ранее удалённые в #442, после 45 reference checks и сохранения private before backup. Exact SDK readback и восемь scoped standard dumps подтвердили отсутствие. Общий Host Widget, Page и восемь действующих links сохранены.
- **Preventive Action**: Перед удалением сверять graph на уровне owning association, а не только Page, и сравнивать исторические удалённые records с текущими ссылками.

### Incident 8 — API typecheck на текущем Node/TS

- **Occurrences**: 1
- **Phase**: Phase 7
- **Symptom**: Две ошибки в прежних неизменённых строках: BodyInit и unknown response.json().
- **Root Cause**: Type declarations текущего окружения для API не включают BodyInit, fetch JSON типизирован как unknown.
- **Fix**: Локальные аннотации RequestInit["body"] и явный существующий ITelegramApiResponse contract; повторный API tsc pass, runtime logic сохранена.
- **Preventive Action**: В API использовать request/response types поддерживаемого runtime и явно обозначать форму JSON.

### Incident 9 — Generator attach/detach и новые границы

- **Occurrences**: 1
- **Phase**: Phase 3/7
- **Symptom**: Первый generator target: 4 сбоя в service registries, relation/model generators.
- **Root Cause**: Кодогенератор искал JSX marker в Component.tsx после выделения ClientComponent.tsx.
- **Fix**: Attach/detach разрешают текущий файл с composition marker, поддерживают старую структуру, новая генерируемая client callback получает isServer={false}. Итог: 22 suites, 300 tests pass.
- **Preventive Action**: Проверять изменение шаблона через generate, attach и detach в существующем и новом варианте.

### Incident 10 — Неполный Studio catalog

- **Occurrences**: 1
- **Phase**: Phase 2/7
- **Symptom**: Первый Studio validate нашёл 12 отсутствующих layer directories шести действующих моделей. Следующие проверки выявили отсутствие public entries, устаревшие schema fixtures, три story discriminators и корни без owning attributes.
- **Root Cause**: Инвентаризация backend модели успела измениться, Studio каталог и schema parser не учитывали новые модели и namespace alias PostgreSQL.
- **Fix**: Шесть model entries созданы штатным scaffold, inventory повторно генерируется без изменений. Parser определяет фактический pg namespace и numeric mode, допустимые fixture поля актуализированы. Три stories используют literal variant; DOM metadata генерируется со статическим owner, model-inspection 75/75.
- **Preventive Action**: Сверять полную инвентаризацию, typed props, metadata roots и Loading stories при добавлении native model.

### Incident 11 — Unit scope требует локальную конфигурацию

- **Occurrences**: 1
- **Phase**: Phase 7
- **Symptom**: Первый test:unit:scoped получил missing DATABASE_USERNAME/PASSWORD; отдельные unit suites инициализируют DB provider.
- **Root Cause**: В текущем checkout нет apps/api/.env.
- **Fix**: Повторный запуск с настроенным dev env из исходного sps-lite через Node --env-file, секреты не копировались. Фактический DB localhost:5468/sps-lite-7.
- **Preventive Action**: Перед запуском модульных и интеграционных тестов проверять фактическое соединение и конфигурацию. Не выводить credentials.

## Implementation

- 2026-12-20T19:18:44Z: Владелец утвердил уточнённый план и последовательную реализацию семи этапов. `Ready for Dev` → `In Dev` подтверждено штатным помощником. Рабочая ветка `codex/issue-481-frontend-structure` в существующем каталоге. Последний комментарий содержит ранее учтённое уточнение по SDK.

- На этом этапе были завершены изменения этапов 1–6 и началась проверка этапа 7. Разбор SDK-чтений зафиксирован в `thoughts/shared/research/singlepage/ISSUE-481-read-closure.tsv`.

## Reusable Learnings

- DOM основной области зависит от эффективного сохранённого варианта, а также от загрузки сессии и разрешённых связей. Статический поиск `main` и Studio-прототипы сами по себе не подтверждают результат работающего Host.
- Массовые структурные расхождения исходников требуют сверки с текущими шаблонами и общими readers. Корректировать генератор вместе с существующими вариантами, а фактическую клиентскую границу проверять через реальный публичный вход.

### Incident 12 — Параллельные прогоны на общей development DB

- **Occurrences**: 1
- **Phase**: Phase 7
- **Symptom**: Integration scoped выявил 18 сбоев, включая PostgreSQL deadlock, 20-секундные тайм-ауты и ошибки ожидаемых rollback. Один timeout оставил fixture purchase.
- **Root Cause**: Jest запускал несколько DB suites одновременно внутри последовательного Nx project target. 17 случаев успешно прошли при одном Jest worker, включая Billing и RBAC. Ещё один случай воспроизводится независимо.
- **Fix**: Повторные scoped suites с `--runInBand`; для commerce fixture точное владение подтверждено по UUID, данным и времени создания. 2 Subjects, 1 Order и 9 owning records удалены согласно предусмотренному cleanup; readback успешен.
- **Preventive Action**: Для DB-backed повторов ограничивать также workers внутри Jest. При сбое cleanup восстанавливать только точный временный graph по идентификаторам и проверять отсутствие всех его корней.

### Incident 13 — Исходный API commerce-checkout

- **Occurrences**: 1
- **Phase**: Phase 7
- **Symptom**: `apps/api/specs/integration/commerce-checkout.integration.spec.ts:430` ожидает `released`, получает `held` при ошибке observer.
- **Root Cause**: Сбой воспроизведён на той же development DB, Bun 1.4.5 и исходных версиях 55 runtime sources из `origin/main`. Проверенное изменение #481 не является причиной.
- **Fix**: Результат исходного и актуального прогона зарегистрирован отдельно. Все 55 текущих файлов восстановлены с проверкой содержимого.
- **Preventive Action**: При повторе интеграционных тестов в явном PATH использовать установленный Bun из `node_modules/.bin`; сравнивать аналогичное поведение на исходном коде и данных.

### Incident 14 — Ключи строк административных таблиц

- **Occurrences**: 1
- **Phase**: Phase 7
- **Symptom**: В `admin/table` и `admin-v2/table` найдены 192 прямых `key={index}` и 99 fallback по index при отсутствии ID. После перестановки записей React может связать локальное состояние с другой строкой.
- **Root Cause**: Шаблоны моделей закрепляли позиционный ключ, а предыдущий file-role аудит проверял memoized rows и явные props без анализа ключей в родительской таблице.
- **Fix**: Все 291 административная таблица использует `entity.id`; проверены остальные списки persisted records, исправлены два шаблона. `admin-row-index-key` проверяет index и fallback, BDD order table сохраняет draft у соответствующего ID при перестановке, успешно.
- **Preventive Action**: Проверять producer ключа в родительской таблице вместе с memoized row и callback. В тесте менять порядок записей и наблюдать, кому принадлежит локальное состояние.

### Incident 15 — Collection metadata и браузерная проверка admin relation

- **Occurrences**: 1
- **Phase**: Phase 7
- **Symptom**: Первая проверка ответа коллекции `orders-to-products` ошибочно ожидала owning `orderId` в каждом HTTP row. Возвращался один корректный ID без detail fields.
- **Root Cause**: REST collection возвращает `metadataOnly: true` и ID, затем реальный SDK читает индивидуальную запись через detail endpoint. Это действующий контракт доступа и гидратации.
- **Fix**: Отдельный browser сценарий с двумя временными заказами проверяет точный ID коллекции, последующий запрос detail и его `orderId`, затем фактически видимую строку. Сценарий успешно завершился. Оба заказа и все их тестовые записи удалены через owning SDK и проверены.
- **Preventive Action**: Проверять metadata collection и реальные detail requests отдельно, затем сверять hydrated UI. Не ожидать приватные detail fields в collection response.

### Incident 16 — Полный return path в callback удаления

- **Occurrences**: 1
- **Phase**: Phase 7
- **Symptom**: Финальный Host tsc показал 159 TS7030. При отсутствии `data.id` обработчик с возвращаемым promise оставлял неявную ветку без return.
- **Root Cause**: Нормализация async row callbacks сохраняла результат SDK mutation, но `noImplicitReturns` требует явного завершения условного пути. Unit-тесты исполняют JavaScript без этого typecheck.
- **Fix**: Явный guard `if (!props.data?.id) return undefined;` и возврат promise по ID в 159 компонентах и двух генераторных шаблонах. Синтаксическая проверка 161 файла успешна. Прежняя webpack-компиляция остановлена, так как её исходная ревизия изменилась. Итоговый Host tsc прошёл 22:36 UTC. Повторный production build запущен 22:38 UTC.
- **Preventive Action**: При переходе от void mutation к ожидаемому promise обязательно проверять тип всех условных return paths до долгой production build.

### Incident 17 — Совмещение с #196

- **Occurrences**: 1
- **Phase**: Phase 7
- **Symptom**: После успешной проверки #481 был опубликован #196. Обнаружены 85 конфликтов.
- **Root Cause**: Обе задачи меняют frontend-представления и инфраструктуру компонентов.
- **Fix**: После сборки исходной ревизии в `origin/main` вошёл #196 (`7948db7c97`, PR #553). Коммиты #481 перенесены на новую базу без пяти несвязанных документов из локального main. Разрешены 85 пересечений, объединены метаданные редактируемых записей, административные readers и разделённые ClientComponent. Проверены все конфликтные изменения и автоматически объединённые пересечения. Общие аудиты: frontend — 12 617 источников, 2 590 вариантов, 0 нарушений и кандидатов на трассировку; record attributes — 7 254 файла, 1 239 размеченных элементов, 1 734 admin bindings, 0 нарушений; SDK — 25 686 источников, 0 нарушений. Проверка размещения, 35 engineering tool tests, typecheck Host/API/Studio, 44 Host tests, 26 shared editor tests, 89 RBAC tests, 8 generator tests и 102 Studio/Framework tests прошли.
- **Preventive Action**: При переносе атрибутов редактора сверять фактическое размещение JSX и ID соответствующей записи; перепроверять оба контракта, тесты редактора и общую сборку.

### Incident 18 — Расхождение схемы подключённой dev-базы

- **Occurrences**: 1
- **Phase**: Phase 7
- **Symptom**: Повтор DB-backed сценария #196 с собственным API остановлен проверкой Consistency на `public.sps_f_s_file`. Read-only диагностика подключённой БД `sps-lite-7` показала дополнительное зарегистрированное поле `title` у модели File из параллельной работы, отсутствующее в схеме текущего `origin/main`. API на порту 4000 работает, но стандартный scenario helper отказался от его использования, поскольку `/api/http-cache/clear` возвращает 404. Регистрация, общая БД и чужие процессы оставлены без изменений. Это ограничивает повтор DB-backed проверок после rebase. Успешные браузерные результаты исходной реализации зафиксированы отдельно.
- **Root Cause**: Схема общей dev-базы опережает исходники проверяемой ветки по одному полю.
- **Fix**: Подтверждена регистрация через read-only запрос. Повтор DB-backed сценария отложен до согласования схемы параллельных задач.
- **Preventive Action**: Проверять актуальное покрытие Consistency перед запуском нескольких checkout на одной dev-базе.
