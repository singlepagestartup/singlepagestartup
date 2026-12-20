---
issue_number: 481
issue_title: "Согласовать основную область страницы между Layout и виджетами"
repository: singlepagestartup
created_at: 2026-12-12T00:27:44Z
last_updated: 2026-12-20T19:10:28Z
status: active
current_phase: plan
---

# Process Log: ISSUE-481 - Согласовать основную область страницы между Layout и виджетами

## Purpose

На главной из #478 отсутствует main. Варианты справки и некоторые экраны кабинета уже создают собственную основную область.

## Phase Status

- Create: completed
- Research: completed
- Plan: in_progress
- Implement: not_started
- Current phase: plan
- Next step: опубликовать уточнённый план с пересчитанной областью SDK-импортов и вернуть Plan in Review.

## Phase Notes

### Create

- Summary: Выделено из #478 по решению владельца.
- Outputs: `thoughts/shared/tickets/singlepagestartup/ISSUE-481.md`, [GitHub #481](https://github.com/singlepagestartup/singlepagestartup/issues/481).
- Notes: В текущую реализацию #478 не входит.

### Research

- Summary: Исследование на `bd72383cf3e85f403afd0e46a671fc36760a5480` (detached HEAD, локальная `main`) готово. Подтверждена композиция Page/Layout, четыре действующих Widget с `main`, условия их отображения и расхождение сохранённых вариантов справки с production-реестрами. Сопоставлены Studio и Startup.
- Outputs: `thoughts/shared/research/singlepagestartup/ISSUE-481.md`, расширенный отчёт `thoughts/shared/research/singlepagestartup/ISSUE-481-frontend-audit.md`, полный список `thoughts/shared/research/singlepagestartup/ISSUE-481-frontend-audit.tsv`, список имён SDK `thoughts/shared/research/singlepagestartup/ISSUE-481-frontend-sdk-imports.tsv`.
- Notes: Входной статус `Research Needed` подтверждён оркестратором штатным helper. Переход `Research in Progress` выполнен штатным helper и подтверждён повторным чтением статуса. Три независимых исследования выполнены проектными ролями codebase-analyzer, codebase-pattern-finder, codebase-locator на `gpt-6.2-sol/xhigh` в выделенном checkout. Код, данные и зависимые проекты не изменялись. Текущих замеров браузера, accessibility tree и Lighthouse нет. До расширения области внешний комментарий оставался черновиком.
- Уточнение от владельца (20 декабря 2026 года): продукт AI Chat больше не актуален и подлежит удалению. Его продуктовые маршруты исключены из целевой проверки #481. Объём удаления, включая использование общих компонентов другими страницами, требует отдельного исследования. Предложенная композиция обычной Page — один `main` в центральном слоте Host Layout, независимо от количества вложенных Widgets; разметка Widgets соответствует их собственному смыслу. Исключения для нескольких Layout и отдельных точек входа остаются предметом исследования.
- Расширение задачи: аудит всех frontend-компонентов, включая существующие file roles, SDK readers, ClientComponent, реестры, генераторы и Code Review. Независимые исследования Widget, остальных моделей/связей и Studio/Host/контрактов объединены с AST-инвентаризацией TypeScript 6.0.3. Проверено 185 production пакетов, 2 097 локальных зарегистрированных директорий, 457 Studio-вариантов. 299 `Component.tsx` содержат клиентскую директиву и 315 передают полный props в клиентский view. Функции штатных проверок SDK imports и зависимостей вызваны из временной копии с явным workspace root; проверено 4 474 несоответствия имён SDK и пять прежних backend нарушений зависимостей, frontend нарушений зависимостей не найдено. Nx graph, runtime-тесты и браузер не запускались. Владелец разрешил публикацию результата и штатный workflow.

#### Опубликованный комментарий

[GitHub research comment](https://github.com/singlepagestartup/singlepagestartup/issues/481#issuecomment-7890746953). Статус `Research in Review` выставлен штатным helper и подтверждён повторным чтением.

```markdown
Research complete: `thoughts/shared/research/singlepagestartup/ISSUE-481.md`

Дополнительное исследование: `thoughts/shared/research/singlepagestartup/ISSUE-481-frontend-audit.md`. Полные списки: `ISSUE-481-frontend-audit.tsv` и `ISSUE-481-frontend-sdk-imports.tsv` в том же каталоге.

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
- Outputs: `thoughts/shared/plans/singlepagestartup/ISSUE-481.md`, [GitHub plan comment](https://github.com/singlepagestartup/singlepagestartup/issues/481#issuecomment-7891717093).
- Notes: Штатным helper подтверждён `Ready for Plan`, затем выполнен и подтверждён переход в `Plan in Progress`. Владелец утвердил семь этапов плана. Page сохраняет возможность подключить несколько Layout, например дополнительную верхнюю панель. В исключительной композиции администратор отвечает за единственный `main`; автоматический выбор, ошибка конфигурации и ограничения числа Layout не предусмотрены. При нескольких стандартных Layout сохраняется действующая диспетчеризация, включая ответ в DOM. Локализованный fallback 404 имеет собственный основной контейнер.
- Уточнение от владельца: у варианта допустимы дополнительные локальные вспомогательные представления, ресурсы и расчёты, необходимые для компактности `Component.tsx` и `ClientComponent.tsx`. Такие части должны оставаться специфичными данному варианту. При представлении существующей бизнес-модели или связи используются её публичный компонент и owning SDK. Состав и роли файлов уточнены в `ISSUE-481-frontend-audit.md`.
- Проверка плана: 7 этапов, 21 проверяемый пункт, локальные ссылки разрешаются. Полный план опубликован комментарием #481 и статус `Plan in Review` выставлен штатным helper, подтверждён повторным чтением. Повторный запуск `checkSdkImports` по всему репозиторию зафиксировал 4 580 исходных позиций, из них 4 474 frontend и 106 вне frontend scope. Production-код, данные, миграции не изменялись. Тесты реализации, сборка и browser verification запланированы на этап исполнения.
- Ревизия плана 20 декабря 2026 года: владелец уточнил, что naming относится только к использованию SDK другой модели/связи. Собственные aliases в backend и frontend, в том числе `api`, `clientApi`, `serverApi` стандартных shared bindings, сохраняются. Штатный статус возвращён в `Plan in Progress`. Предпросмотр обновлённого AST-check отфильтровал 4 402 ложных для целевого правила срабатывания. Осталось 178 позиций (87 frontend, 91 backend и другие callers), включая две неправильные SDK-привязки Social Widget. Обновлены план, исследование, `ISSUE-481-frontend-sdk-imports.tsv` и полный `ISSUE-481-cross-entity-sdk-imports.tsv`. Предусмотрено исправление правил Code Review и checker на этапе реализации. Собственные aliases не подлежат массовому переименованию.

### Implement

- Summary: —
- Outputs: —
- Notes: —

## Incident Log

<!-- incident-count: 4 -->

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
- **References**: `libs/modules/rbac/models/widget/README.md:80–93`, `libs/modules/website-builder/models/widget/README.md:150–162`, `thoughts/shared/research/singlepagestartup/ISSUE-481.md`, раздел 4.

### Incident 3 — Повторный аудит frontend без локальных зависимостей

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: В выделенной директории отсутствует `node_modules`, упомянутый в #478 локальный AST-скрипт не входит в Git, штатный SDK import checker не может импортировать TypeScript.
- **Root Cause**: Предыдущий временный артефакт и установленные зависимости принадлежат другой рабочей среде.
- **Fix**: `npm pack --offline typescript@6.0.3` доставил из npm cache один AST parser во временный каталог. Независимые AST-проверки выполнены на исходниках текущего checkout. Экспортируемые функции `checkSdkImports` и `checkModuleDependencies` штатных скриптов проверены с явным workspace root через временную копию. Сводные списки сохранены в Git-visible research paths. Полные проверки приложения, включая Nx project graph, остаются открытыми.
- **Preventive Action**: При последующем исполнении вынести повторяемую проверку file roles в существующий набор `tools/agents`, учесть допустимые исключения и сохранить измеримый список кандидатов. Устанавливать зависимости для реализации и тестирования штатно в текущем рабочем каталоге.
- **References**: `thoughts/shared/research/singlepagestartup/ISSUE-478-frontend-audit.md:81–114`, `tools/agents/sdk-imports.mjs`, `tools/agents/module-dependencies.mjs`, `thoughts/shared/research/singlepagestartup/ISSUE-481-frontend-audit.md`.

### Incident 4 — Собственный SDK ошибочно вошёл в очередь переименования

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: Исходный checker требует `layoutClientApi`/`layoutServerApi` от стандартного Host Layout, хотя его SDK принадлежит самому Layout.
- **Root Cause**: Предыдущая формулировка правила и функция `findViolations` определяли допустимое `api` лишь для непарного SDK собственной модели. Собственные model/relation SDK в стандартных шаблонах оказались в общей очереди переименования.
- **Fix**: Область naming согласована как межсущностная. Временный AST-check сопоставляет владельца файла и SDK по модулю, виду model/relation и slug. Пересчитаны и сохранены 178 фактических позиций. План предусматривает корректировку канонического правила, проверяющего и тестов при реализации.
- **Preventive Action**: Проверять import path и точного владельца SDK до анализа имени. Собственный `api`, `clientApi`, `serverApi` разрешены без массового переименования; для чужого SDK сохраняется контекстное имя в backend и frontend. Не маскировать неверный SDK owner переименованием alias.
- **References**: `tools/agents/sdk-imports.mjs:76–110`, `.agents/workflows/engineering/review_pr.md:185–205`, `libs/modules/host/models/layout/frontend/component/src/lib/singlepage/default/index.tsx:1–13`, `thoughts/shared/research/singlepagestartup/ISSUE-481-cross-entity-sdk-imports.tsv`.

## Reusable Learnings

- DOM основной области зависит от эффективного сохранённого варианта, а также от загрузки сессии и разрешённых связей. Статический поиск `main` и Studio-прототипы сами по себе не подтверждают результат работающего Host.
- Массовые структурные расхождения исходников требуют сверки с текущими шаблонами и общими readers. Корректировать генератор вместе с существующими вариантами, а фактическую клиентскую границу проверять через реальный публичный вход.
