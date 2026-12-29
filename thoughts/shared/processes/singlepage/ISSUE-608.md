---
issue_number: 608
issue_title: "Billing. Разрешить отрицательный остаток для явно настроенных кошельков"
repository: singlepagestartup
created_at: 2026-12-26T01:18:10Z
last_updated: 2026-12-29T22:36:44Z
status: cancelled
current_phase: implement
---

# Process Log: ISSUE-608 — Billing. Разрешить отрицательный остаток для явно настроенных кошельков

## Purpose

Billing. Разрешить отрицательный остаток для явно настроенных кошельков

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: cancelled
- Current phase: implement
- Next step: Работу остановили. Реализация остаётся в ветке `codex/issue-608-wallet-accounting` без слияния в `main`.

## Phase Notes

### Create

- Summary: Подготовлены условия применения, критерии проверки и границы задачи.
- Outputs: [Локальная задача](../../tickets/singlepage/ISSUE-608.md), [GitHub #608](https://github.com/singlepagestartup/singlepagestartup/issues/608). Triage → Research Needed.
- Notes: Приоритет medium и размер medium — предварительная оценка по затронутым операциям. Связанная работа — #448.

### Research

- Summary: Обычные проводки требуют покрытия с учётом удержаний. Оплата выполненной работы в RBAC уже допускает долг покупателя. Тикет оставлял открытыми полномочия на настройку и границы учётного списания.
- Outputs: [Исследование](../../research/singlepage/ISSUE-608.md), [комментарий в задаче](https://github.com/singlepagestartup/singlepagestartup/issues/608#issuecomment-8196022099). Исследование принято.
- Notes: На `main` (`7cc740896c`) в подключённой базе проверены отказ в переводе 130 USD при остатке 100 USD, выписка с отрицательным остатком, освобождение удержания и повтор пополнения. Тестовые записи откатились. На исходном коде прошли 177 тестов. После прогона в базе осталось 37 активных кошельков, 50 строк балансов и 641 транзакция, как до проверки. Новых кошельков, балансов, транзакций, Invoice и Payment Intent за время проверки не осталось.
- Проверены оба набора API-сценариев, четыре интеграционных и четыре модульных и компонентных набора. Состав и результаты перечислены в [исследовании](../../research/singlepage/ISSUE-608.md#проверки-исходного-состояния). Браузер и внешние платёжные сервисы не использовались. Проверка реализации №608 остаётся открытой.

### Plan

- Summary: Пользователь согласовал три этапа. Сначала показать долг в Studio, затем добавить настройку и учётную команду с раздельными правами, после этого проверить результат через API, SDK и встроенный Browser.
- Outputs: [План](../../plans/singlepage/ISSUE-608.md), [комментарий в задаче](https://github.com/singlepagestartup/singlepagestartup/issues/608#issuecomment-8197048089).
- Notes: По умолчанию оба права получает только администратор. Правила расчёта за выполненную работу сохраняются. Локальный `main` обновлён до `9d4a835e77`. С момента исследования изменились только зависимости `apps/llm`.

### Implement

- План утверждён в диалоге. GitHub подтвердил переход через Ready for Dev в In Dev. [Ход работы](../../handoffs/singlepage/ISSUE-608-progress.md).

- В ветке от `b32f39886e` добавлены миграция Wallet, учётная операция с комиссией, две команды Subject, два права и их назначения. Миграция сохранила остатки. У всех 37 кошельков на момент обновления разрешение выключено.
- Во встроенном Browser проверены личный и корпоративный счета, квитанция, отзыв и возврат доступа и история Admin V2. Вторая сессия работала через серверный SDK. После проверки удалены только временные записи.
- Ветка обновлена до `d2e2628bf5`. Изменились зависимости, в том числе Radix, Hono и PostgreSQL-клиент. Повторно прошли сценарии №608 и №609, интеграционные проверки проводок, банка и расчётов за работу, проверки обоих SDK, денежных сумм, Admin V2 и Studio.
- В №448 на обновлённых зависимостях прошли 17 проверок вместе и одна отдельно. В общих наборах воспроизведены ошибки исходной ревизии. [Итоги сравнения и ограничения](../../handoffs/singlepage/ISSUE-608-progress.md#verification).
- 29 декабря 2026 года заказчик выбрал другой подход. По решению пользователя задача снята с разработки. Код сохранён отдельно для справки.

## Incident Log

<!-- incident-count: 8 -->

### Incident 1 — Запуск gh_retry

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: При прямом запуске `.claude/helpers/gh_retry.sh` оболочка вернула `Permission denied`.
- **Root Cause**: Файл определяет функции Bash и не имеет права на исполнение.
- **Fix**: После `source .claude/helpers/gh_retry.sh` вызов `gh_retry issue view` вернул задачу и комментарии.
- **Preventive Action**: Подключать файл в том же сеансе Bash, где вызывается функция.
- **References**: `.claude/helpers/gh_retry.sh`, `.agents/workflows/engineering/core/20-plan.md`

### Incident 2 — Версия Bun для сервисов Billing

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: Системный Bun 1.3.6 остановился при импорте undici с ошибкой `webidl.util.markAsUncloneable is not a function` до обращения к базе.
- **Root Cause**: В системной версии отсутствует нужная undici функция из `node:worker_threads`.
- **Fix**: Проверка с откатом прошла через `./node_modules/.bin/bun` 1.4.5. В `package-lock.json` указан Bun 1.5.0.
- **Preventive Action**: Перед запуском сервисов проверить версию исполняемого файла. В npm-скриптах локальный Bun имеет приоритет.
- **References**: `package.json`, `node_modules/undici/lib/web/webidl/index.js:5,149`

### Incident 3 — Границы учётной операции

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: Тикет допускает разные трактовки того, кто может списать больше доступного остатка.
- **Root Cause**: Перевод, checkout и выплата используют общий механизм проводок. У расчёта за уже выполненную работу есть отдельное правило.
- **Fix**: Для учётной операции согласована отдельная команда. Обычные операции сохраняют проверку покрытия.
- **Preventive Action**: В плане и тестах разделить право менять настройку, право списывать и факт владения счётом.
- **References**: [Исследование](../../research/singlepage/ISSUE-608.md#open-questions), подтверждение в диалоге 29 декабря 2026 года.

### Incident 4 — Долгие транзакции в проверках

- **Phase**: Implement
- **Occurrences**: 4
- **Symptom**: В первом прогоне №448 PostgreSQL сообщил о взаимной блокировке при создании назначения. Тест генерации иллюстрации вышел за предел в 120 секунд. При входе и записи через MCP запросы ждали ответа. В отдельном прогоне расчётов за работу взаимная блокировка прервала очистку после проверки аванса.
- **Root Cause**: В подключённой базе одновременно шли длительные транзакции. В `pg_stat_activity` запросы на изменение записей ожидали завершения транзакции с открытой точкой сохранения.
- **Fix**: После освобождения блокировок повторный вход владельца и запись MCP прошли. В №448 прошли 17 проверок, восемнадцатая прошла отдельно за 104 секунды при прежнем лимите. Временные записи аванса сверены по ID из журнала и связям с тестовой валютой и удалены в одной транзакции.
- В общем прогоне тайм-аут прервал подготовку данных. Следующие тесты не смогли заново создать магазин с тем же ID. По ID из ошибки и связям с задачей сверены и удалены шесть временных записей. В отдельном прогоне прошли все 13 проверок расчётов и доступа.
- При повторе №448 на обновлённых зависимостях взаимная блокировка привела к повторной постановке задания в очередь. После освобождения базы `image-order` прошёл отдельно за 82 секунды.
- **Preventive Action**: Завершать проверку изменяемых данных в Browser до запуска длительных сценариев. При задержках проверить `pg_blocking_pids`.
- **References**: `npm run test:scenario:issue -- singlepagestartup 448`

### Incident 5 — Схема Wallet в Studio

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Проверка каталога Studio обнаружила, что поле `allowNegativeBalance` отсутствует в локальных записях Wallet.
- **Root Cause**: Схема таблицы изменилась, а пример таблицы в Studio сохранил старый состав полей.
- **Fix**: Генератор `scaffoldEntity` обновил только `data.json` и `interface.ts` у Wallet. Существующие ID сохранены.
- **Preventive Action**: После изменения полей при проверке каталога сравнивать также схему и записи Studio.
- **References**: `tools/studio/design-system/catalog.test.ts`, `apps/studio/modules/billing/wallet/singlepage/admin-v2-table/`

### Incident 6 — ID кошелька в тесте резерва

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Тест нового резерва прервался до проверки покрытия при включении настройки.
- **Root Cause**: В данных теста `buyer` уже содержит строку ID, поэтому `buyer.id` вернул `undefined`.
- **Fix**: Вызов настройки получил `buyer`. Проверка отказа в резерве прошла.
- **Preventive Action**: При расширении сценария проверять тип результата функции, которая готовит счета.
- **References**: `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/billing/work-ledger/integration.spec.ts`

### Incident 7 — Регистрация таблиц в общей базе

- **Phase**: Implement
- **Occurrences**: 4
- **Symptom**: После успешной миграции проверка Consistency вновь потребовала регистрации трёх таблиц Billing. Тестовый API не смог запуститься.
- **Root Cause**: Во время проверки состав полей в реестре подключённой базы изменился. В записи Wallet пропало поле `allowNegativeBalance`, хотя столбец остался. У Transaction и Transaction Settlement в реестре появились поля, которых нет в этой ревизии.
- **Fix**: Штатные цели `repository-migrate` для Wallet, Transaction и Transactions to Transactions зарегистрировали схему текущей ветки. Столбцы `event_date`, `direction` и `allocated_amount` остались на месте. Проверка охватила 213 из 213 ресурсов без задержки. Оба API-сценария прошли.
- **Preventive Action**: При одновременной работе с разными схемами на одной базе проверять реестр перед запуском API.
- **References**: `libs/shared/backend/database/config/src/lib/migrate/capture/index.ts`, `libs/middlewares/src/lib/consistency/index.ts`

### Incident 8 — Загрузка Radix в тестах Studio

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: После обновления зависимостей два теста Studio завершились с ошибкой `Cannot access window outside of the DOM`.
- **Root Cause**: При первом импорте компонента Radix проверял доступность DOM до установки JSDOM.
- **Fix**: Тест загружает компонент после подготовки окружения. Все три теста прошли.
- **Preventive Action**: В этом наборе загружать компоненты с Radix внутри `inBrowser`.
- **References**: `apps/studio/modules/rbac/widget/singlepage/subject-me-wallet-accounts/AccountOperationPreview.test.tsx`

## Reusable Learnings
