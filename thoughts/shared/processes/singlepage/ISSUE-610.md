---
issue_number: 610
issue_title: "Billing. Поддержать плановые транзакции и учёт внешних фактов без движения средств"
repository: singlepagestartup
created_at: 2026-12-26T22:01:40Z
last_updated: 2026-12-30T00:24:33Z
status: complete
current_phase: complete
---

# Process Log: ISSUE-610 — Billing. Поддержать плановые транзакции и учёт внешних фактов без движения средств

## Purpose

План и факт в Billing с явным завершением и без повторной оплаты.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: completed
- Current phase: complete
- Next step: Ручное ревью PR №623. Перед слиянием разобрать оставшиеся ошибки общего прогона и подтвердить ручные сценарии.

## Phase Notes

### Create

- Summary: Подготовлены переходы состояний, критерии сверки, проверки повторов, доступа и совместимости.
- Outputs: [Локальная задача](../../tickets/singlepage/ISSUE-610.md), [GitHub #610](https://github.com/singlepagestartup/singlepagestartup/issues/610). Triage → Research Needed.
- Notes: Приоритет high и размер large предварительны. Изменения затрагивают схему, команды, оба SDK и выборки.

### Research

- Summary: Проверены ограничения PostgreSQL, пути платежа и квитанции, обе стороны связей и права на историю. В локальной базе 641 транзакция, у 394 связей с валютой не задана точность. База открывалась только для чтения.
- Outputs: [Исследование](../../research/singlepage/ISSUE-610.md), [комментарий в задаче](https://github.com/singlepagestartup/singlepagestartup/issues/610#issuecomment-8196179057). В GitHub Project подтверждён статус Research in Review.
- Notes: Ветка `issue-610-billing-entries` создана по запросу пользователя в отдельном worktree от `7cc740896c`. Открыты вопросы о разных валютах и дне старой проводки. После реализации нужны все виды регрессионных тестов на подключённой локальной базе.
- Проверка окружения до изменений. В исходной ревизии Nx нашёл 42 проекта с модульными тестами и 22 с интеграционными. В API зарегистрировано 34 файла сценариев по 18 задачам. Обязательные переменные заданы. Файл демоурока находится в закрытом хранилище исходного каталога. Для браузерных тестов путь задаёт `FILE_STORAGE_PRIVATE_DIRECTORY`. Сценарий первого администратора требует пустой базы, в текущей уже есть учётные записи. Отдельные прогоны `:live` оплачиваются у провайдера и сохраняют историю. Тесты пока не запускались.

### Plan

- Пользователь подтвердил исследование и правила для даты UTC и разных валют, поручил продолжить все этапы до PR.
- [План](../../plans/singlepage/ISSUE-610.md) и [комментарий](https://github.com/singlepagestartup/singlepagestartup/issues/610#issuecomment-8196978701). Проверены переходы Plan in Review → Ready for Dev → In Dev.

### Implement

- [Ход работы](../../handoffs/singlepage/ISSUE-610-progress.md). До миграции сохранены резервная копия и контрольные суммы истории 37 кошельков, 50 балансов и обязательств, 641 квитанции.

- Реализован личный журнал Billing, маршруты Subject, клиентский и серверный SDK. Миграции и проверка Consistency прошли. Обычные платёжные чтения не показывают записи журнала.
- Все пять сценариев задачи прошли. После повторных проверок исходные суммы, удержания, история и квитанции совпали. В общем наборе есть ошибки. [Результаты сравнения с исходным кодом](../../handoffs/singlepage/ISSUE-610-progress.md#verification) приложены для ревью.
- Подготовлен к ручному ревью [PR №623](https://github.com/singlepagestartup/singlepagestartup/pull/623). В [описании](../../prs/singlepage/623_description.md) указаны результаты и порядок обновления базы. После программного ревью повторно прошли все 20 проверок журнала. Ограничения общего прогона и сборки OpenAPI сохраняются.

- По замечаниям к PR №623 исправлены имена операций, параметры SDK и время события. [Результаты повторной проверки](../../handoffs/singlepage/ISSUE-610-progress.md#исправления-по-ревью-pr-623) включают выдачу и отзыв независимых прав чтения и записи.

- По решению владельца создание плана и внешнего факта требует одного права. В личном счёте пользователь планирует перевод и подтверждает его вручную. При частичной оплате остаток по умолчанию остаётся на том же плане. Галочка завершает план досрочно. [Проверка обоих вариантов и отзыва прав](../../handoffs/singlepage/ISSUE-610-progress.md#плановые-переводы-в-личном-счёте).

## Incident Log

<!-- incident-count: 5 -->

### Incident 1 — История кошелька переехала из репозитория в сервис

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: В текущем `repository.ts` нет строк 80–141, указанных в задаче.
- **Root Cause**: Ссылка указывает на ревизию до изменения №609.
- **Fix**: Сверил исходный файл с `main` и проследил фильтрацию основной выборки и курсора в `WalletReads.walletOperationRows`.
- **Preventive Action**: При проверке истории начинать с `listWalletOperations` и учитывать вызов `populateRows` из деталей кошелька.
- **References**: [№609](https://github.com/singlepagestartup/singlepagestartup/commit/e462ede6bee8c8bb5ba7e70c68a914a7e7eb294e), `libs/modules/billing/models/transaction/backend/app/api/src/lib/service/singlepage/wallet-reads.ts:113–227`.

### Incident 2 — Проверка точности валюты

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: API принял план на 0,001 USD.
- **Root Cause**: В подключённой базе у USD восемь знаков после запятой. В тесте ожидалось два.
- **Fix**: Проверена сумма с девятью знаками. В интеграционном тесте отдельная валюта с двумя знаками.
- **Preventive Action**: При проверке денежных сумм сверять точность со снимком деноминации и настройкой валюты.
- **References**: `apps/api/specs/scenario/singlepagestartup/issue-610/transactions/scenario.spec.ts`.

### Incident 3 — Повторная регистрация таблиц

- **Phase**: Implement
- **Occurrences**: 5
- **Symptom**: После успешной проверки 213 таблиц новые процессы API перестали запускаться. Consistency указал на Transaction, связь транзакций и Wallet.
- **Root Cause**: Набор колонок в реестре общей локальной базы сменился во время проверки. В нём появились изменения Wallet из другой ветки и пропали новые поля журнала. Сами колонки в PostgreSQL сохранились.
- **Fix**: Повторно запущены миграции этих трёх сущностей и проверка Consistency для ветки №610. API возобновил работу. При повторении расхождения обновлены только затронутые таблицы. Последняя проверка подтвердила 213 из 213 ресурсов без задержки.
- **Preventive Action**: При смене ветки со своей схемой заново сверять реестр и согласовывать время миграций на общей базе.
- **References**: `libs/shared/backend/database/config/src/lib/migrate/capture/index.ts`.

### Incident 4 — Блокировка при записи плана

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: При одновременной работе с валютой PostgreSQL прервал запись плана с кодом 40P01.
- **Root Cause**: Для снимка точности валюты журнал запрашивал FOR UPDATE. При наличии ссылок на валюту два соединения могли ждать друг друга.
- **Fix**: Сервис Currency читает валюту с FOR SHARE. Изменение точности по-прежнему требует FOR UPDATE.
- **Preventive Action**: В интеграционном тесте параллельный платёж запрашивает KEY SHARE NOWAIT до завершения записи факта. Тест воспроизвёл конфликт до исправления и прошёл после него.
- **References**: `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/billing/transaction.integration.spec.ts`.

### Incident 5 — Ссылки OpenAPI после объединения создания транзакций

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Redocly не смог собрать описание операций с транзакциями из корневого файла OpenAPI.
- **Root Cause**: После объединения создания плана и факта описание Subject уже использовало один POST, а корневой файл по-прежнему ссылался на два удалённых пути.
- **Fix**: Удалены обе ссылки, добавлены пути расчёта и подтверждения перевода и описание ответа 409. Все десять операций собираются вместе.
- **Preventive Action**: При проверке отдельных операций брать ссылки из корневого файла, чтобы заметить расхождения с описанием модели.
- **References**: `apps/openapi/openapi.yaml`, `libs/modules/rbac/models/subject/sdk/model/src/lib/paths.yaml`.

## Reusable Learnings
