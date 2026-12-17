## Summary

Closes #213

Если клиент потерял ответ после покупки или Telegram повторно доставил событие, сервер может получить один запрос дважды, в том числе на разных экземплярах API. Теперь по идентификатору операции можно найти первую попытку. Если изменились условия покупки или содержимое события, сервер сообщает о конфликте. Для новой операции нужен новый идентификатор.

## Changes

- **[Покупка](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-213/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/purchase-attempt.ts) и [оплата](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-213/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/payment-dispatch.ts).** Subject сохраняет служебную Action вместе с корзиной, при повторе проверяет владельца и состав заказа. Для завершённой или отменённой покупки действует окно повтора в 30 дней. Если исход оплаты неизвестен, запись сохраняется до сверки. Billing по-прежнему формирует позиции чека PayKeeper. За подготовку документа SPS и отправку уведомлений отвечает очередь Broadcast.
- **[Telegram и Social](https://github.com/singlepagestartup/singlepagestartup/blob/d6664739505c4e2c012f69eaa1fc4a5bacc1550e/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/chat/message-create.ts), фоновые задания.** Сервисы передают идентификатор входящего события при создании темы и сообщения. Обработка уведомлений, аудио и платных заданий учитывает уже выполненные шаги.
- **[CRM](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-213/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/crm/form/request.ts), [файлы](https://github.com/singlepagestartup/singlepagestartup/blob/d6664739505c4e2c012f69eaa1fc4a5bacc1550e/libs/modules/file-storage/models/file/backend/app/api/src/lib/service/singlepage/public-upload.ts) и [Knowledge](https://github.com/singlepagestartup/singlepagestartup/blob/d6664739505c4e2c012f69eaa1fc4a5bacc1550e/libs/modules/knowledge/models/source/backend/app/api/src/lib/service/singlepage/index.ts).** Форму отправляет только Subject с действующим JWT, включая гостя. Повтор с тем же Subject, формой и `submissionId` возвращает сохранённую заявку. Изменение данных при повторе даёт 409. В API Form и Request остался административный CRUD. Перед публикацией файла, аватара или индекса сервис проверяет актуальность версии.
- **[Граф Nx](https://github.com/singlepagestartup/singlepagestartup/blob/d6664739505c4e2c012f69eaa1fc4a5bacc1550e/tools/agents/module-dependencies.mjs).** Тесты, которым нужны глобальные middleware или рендеринг Host, перенесены в приложения. Удалены семь обратных импортов. Проверка зависимостей теперь ищет циклы во всём графе проектов Nx.

## Verification

### Покупка и очистка после ревью

- [x] Прошли 224 модульных и 116 интеграционных тестов, шесть сценариев #213 и три сценария исполнения заказа #418. Сборка API, TypeScript и ESLint для 54 файлов прошли. Consistency охватывает все 212 ресурсов.
- [x] Две вкладки Chromium повторили покупку после потери ответа. В БД остались один заказ, один платёж и один счёт. При недоступности генератора документ и уведомление ждали в очереди. После восстановления и повторной обработки появился один приватный файл чека.

**После ревью CRM**

- [x] Прошли 108 тестов в 13 наборах и сборка API. TypeScript и ESLint проверили семь затронутых файлов без ошибок. Проверены JWT гостя, Subject со связанной учётной записью, попытка подменить автора и отозванная сессия.
- [x] Две вкладки Chromium отправили одну заявку через два экземпляра API. Оба ответа содержали один ID. Другой гость получил свой ID. Авторы обеих заявок совпали с владельцами JWT. Тест использовал временную форму и имитацию отправки уведомлений.

**После исправления экспорта типов**

- [x] TypeScript сформировал декларации для 14 файлов без ошибок. Первый запуск `npm run host:build` выявил 21 ошибку TS4023 и TS4053. Явный экспорт `IPurchaseAttempt`, `IIndexAttempt` и `ICartOrder` устранил их. Скомпилированный JavaScript этих трёх файлов не изменился.
- [x] Прошли 52 теста в четырёх наборах Jest для заказов, создания корзины и индексации Knowledge. ESLint по трём файлам прошёл.
- [x] Повторная сборка `npm run host:build` прошла, включая проверку типов и генерацию восьми статических страниц. Сборки API и Telegram также прошли с указанным ниже `NODE_PATH`. Файл сборки API совпал с предыдущим байт в байт.

**На первом коммите `d666473950`**

- [x] TypeScript проверил 225 изменённых файлов без диагностик. ESLint по изменённым файлам, `node tools/agents/code-placement.mjs` и `git diff origin/main...HEAD --check` прошли.
- [x] Прошли 143 теста Jest в 14 наборах, 10 тестов `node --test tools/agents/module-dependencies.test.mjs` и 12 проверок `npm run admin-v2:relations:check`. В графе Nx 46 проектов, циклов нет.

**На этапе реализации и перед коммитом**

- [x] `npx nx run api:db:migrate` и `npx nx run @sps/providers-db:consistency-check` на подключённой базе разработки.
- [x] В основном и повторных запусках прошли 5 082 модульных теста. После исправления фикстур прошли все 282 теста в 28 затронутых интеграционных наборах. Шесть сторонних проверок API отключены настройками среды.
- [x] `npm run test:scenario:issue -- singlepagestartup <номер>` для #213, #258, #418 и #448. Прошли 39 из 39 сценариев с двумя экземплярами API, общей базой PostgreSQL и Redis. Два одновременных подтверждения тестовой оплаты и повтор дали одну проводку.
- [x] В браузере двойной клик добавил одну позицию в корзину, двойное удаление очистило обе вкладки. При повторной передаче одного события через два API совпали ID сообщения. Изменение тела дало 409, новое событие с тем же текстом создало отдельное сообщение.
- [x] Сборки API через `bun build server.ts --target bun` и Telegram через `npm run telegram:build` прошли с `NODE_PATH="$PWD/node_modules/next/dist/compiled"` от корня репозитория. Без этой переменной Bun не находит необязательный пакет Next.js `@opentelemetry/api`.

**Открытые проверки**

- [ ] Сборку OpenAPI блокируют ссылки с неверным регистром имён файлов. Сравнение с предыдущей ревизией по 477 YAML-файлам показало те же 200 несовпадений.

- [ ] `npx nx run @sps/rbac:tsc:build --parallel=1` доходит до четырёх зависимостей с ошибками TypeScript. Все 17 диагностик воспроизведены на исходниках или конфигурации `37c2efd385`.
- [ ] `npm run check:module-dependencies` показывает 46 проектов и **0 циклов**. Остались пять прежних нарушений порядка импортов. Общий ESLint выявил восемь дублирующихся импортов в неизменённых файлах. `node tools/dev/audit-consistency-reads.mjs` даёт те же 145 замечаний, что и на базовой ревизии.
- [ ] До слияния проверить потерю ответа реального платёжного провайдера на тестовом магазине, команды и голосовые сообщения в изолированной группе Telegram и результат повторных операций в авторизованном Admin.

## Downstream migration

Остановите API и фоновые обработчики, затем выполните `npx nx run api:db:migrate`. Для установок с Order `0010` команда применит Action `0010`, перенесёт попытки покупки и ожидающие задания до удаления четырёх полей в Order `0011`. При неоднозначном владельце исправьте связи заказа и повторите команду. Проверьте Knowledge Source `0002`. После запуска включите `rbac-module-subjects-check` для повторной доставки и очистки. Сверьте неизвестные результаты оплаты с провайдером.

Если проект вызывал `requestCreate` из SDK формы, перейдите на `api.crmModuleFromRequestCreate` из SDK Subject. Передавайте JWT текущего Subject, его ID, ID формы и `data: { submissionId, steps }`. Загрузите разрешение для маршрута с обоими ID через `npx nx run api:db:seed`. Перед удалением старых разрешений проверьте связи с ролями и оплатой.

Проверьте собственные SDK и переопределения Startup. Повтор должен передавать исходный `requestId`, `submissionId` или ID события Telegram. Сохраните проверки владельца и версии. Тесты с глобальными middleware размещайте в API, с рендерером Host — в Host.

Запустите проверку Consistency и [сценарии на двух API](https://github.com/singlepagestartup/singlepagestartup/blob/d6664739505c4e2c012f69eaa1fc4a5bacc1550e/apps/api/README.md#testing-retries-across-api-processes). Сверьте число заказов, проводок, уведомлений и вложений при повторе и при новом ID. Проверьте наследуемые и переопределённые варианты Startup, затем граф Nx.

## Notes

Для отправки CRM-формы обязателен `submissionId`. При одновременной смене аватара один из файлов может остаться без связи с профилем. Сервис сохраняет его, поскольку другие объекты могут ссылаться на этот файл. Подробности и ограничения собраны в [отчёте по #213](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-213/thoughts/shared/handoffs/singlepagestartup/ISSUE-213-progress.md).

**Для журнала изменений.** Повтор покупки, отправки формы или входящего события с прежним идентификатором учитывает результат первой попытки. Устранены циклы в графе проектов Nx.
