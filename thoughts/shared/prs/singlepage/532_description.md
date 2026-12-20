## Summary

Closes #213

Повтор покупки, отправки формы или входящего события с прежним идентификатором учитывает результат первой попытки, даже если запрос принял другой экземпляр API. После подтверждённого отказа можно устранить причину и повторить запрос. Если провайдер мог выполнить операцию, а ответ потерялся, сервис сохраняет состояние для сверки.

## Changes

- **[Покупка](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-213/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/purchase-attempt.ts) и [оплата](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-213/libs/modules/billing/models/payment-intent/backend/app/api/src/lib/service/singlepage/provider-checkout.ts).** Subject сохраняет покупку в служебной Action и проверяет владельца и состав корзины. Billing возвращает Payment Intent в `prepared` после сбоя подготовки или подтверждённого отказа в создании счёта. Позиции для чека PayKeeper сохранены. Для завершённых и отменённых покупок окно повтора составляет 30 дней.
- **[Уведомления о заказе](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-213/libs/modules/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/payment-effects.ts).** Постановка уведомления в очередь и отметка о выполнении фиксируются вместе для каждого получателя. После остановки между уведомлениями администратора и покупателя обработчик продолжает с покупателя. После трёх отказов оператор может вернуть неистёкшее уведомление из `error` в `new`. Доставленные части повторно не отправляются.
- **[CRM](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-213/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/crm/form/request.ts).** Форму отправляет Subject с JWT, включая гостя. Повтор с тем же автором, формой и `submissionId` возвращает одну заявку и восстанавливает недостающие уведомления. Изменение ответов даёт 409. В Form и Request остался административный CRUD.
- **Telegram, Social и OAuth.** Повторная доставка события сохраняет одно сообщение. Транскрибация учитывает уже обработанные файлы. OAuth проверяет конфигурацию до использования одноразового кода.
- **[Файлы](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-213/libs/modules/file-storage/models/file/backend/app/api/src/lib/service/singlepage/public-upload.ts) и [Knowledge](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-213/libs/modules/knowledge/backend/app/api/src/lib/indexer/index.ts).** После отказа хранилища можно повторить загрузку с тем же ключом. Смена аватара учитывает версию файла. Индексация возобновляется после исправления ключа, снятия ограничения частоты запросов или отката публикации в PostgreSQL.
- **Nx и правила разработки.** Тесты с глобальными middleware и рендерером перенесены в API и Host. Проверка зависимостей ищет циклы во всём графе. Правила миграций учитывают исходное состояние целевой ветки и уже развёрнутые версии.

## Verification

### Перед отправкой текущего коммита

- [x] Jest с `--runInBand --runTestsByPath` проверил 289 модульных тестов в затронутых наборах. После изоляции тестовых векторов все 37 интеграционных тестов Knowledge прошли три раза подряд. Раньше одинаковое расстояние до нескольких документов влияло на первую десятку результатов.
- [x] TypeScript и ESLint проверили 270 изменённых файлов TypeScript и TSX. После правки теста Knowledge обе проверки повторены для этого файла. Прошли `node tools/agents/code-placement.mjs`, `git diff --check` и сборка API через `bun build apps/api/server.ts --target bun` с `NODE_PATH="$PWD/node_modules/next/dist/compiled"`.
- [x] Прошли `npm run host:build`, сборка Telegram через `bun build server.ts --target bun` из `apps/telegram` и все 10 тестов `node --test tools/agents/module-dependencies.test.mjs`.

### Во время проверки повторов

- [x] Прошли 229 модульных и 140 интеграционных тестов Jest. Эти наборы частично пересекаются с проверками перед коммитом. Проверены остановка после уведомления администратора, сбой постановки письма CRM при успешной постановке Telegram и повтор загрузки файла после отказа.
- [x] `npm run test:scenario:issue -- singlepagestartup 213` и аналогичный запуск для #258 прошли на двух API с общими PostgreSQL и Redis. Всего 10 сценариев. После первого тайм-аута покупки последовательные прогоны прошли полностью.
- [x] [Сценарии Knowledge](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-213/apps/api/specs/scenario/singlepagestartup/issue-213/knowledge-retry.scenario.spec.ts) использовали локальный HTTP-сервер. Второй API повторил индексацию после 401 и 429. После обрыва связи второго запроса к провайдеру не было.
- [x] `npx nx run @sps/providers-db:consistency-check` подтвердил покрытие 212 из 212 ресурсов и нулевую задержку.

### Ранее в этой ветке

- [x] В двух вкладках Chromium проверены покупка после потери ответа, повтор заявки CRM и изменение корзины. В БД остались один заказ, один счёт и одна заявка на соответствующую операцию. Для другого гостя создана отдельная заявка.
- [x] Проверены `npx nx run api:db:migrate`, сборки API, Host и Telegram, 39 сценариев по #213, #258, #418, #448, включая два варианта конфигурации магазина. История запусков и исправлений есть в [отчёте по #213](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-213/thoughts/shared/handoffs/singlepagestartup/ISSUE-213-progress.md).

### Открытые проверки

- [ ] До слияния проверить потерю ответа провайдера на тестовом магазине, команды и голосовые сообщения в изолированной группе Telegram и результат повторов в авторизованном Admin. В автоматических сценариях внешние провайдеры имитировались.
- [ ] `npm run check:module-dependencies` показывает 46 проектов и 0 циклов. Остались пять прежних нарушений порядка импортов. Общий ESLint выявил восемь дублирующихся импортов в неизменённых файлах. `node tools/dev/audit-consistency-reads.mjs` даёт те же 145 замечаний, что и на базовой ревизии.
- [ ] Сборку OpenAPI блокируют несовпадения регистра имён файлов. Для `npx nx run @sps/rbac:tsc:build --parallel=1` все 17 диагностик воспроизведены на исходниках или конфигурации `37c2efd385`.

## Downstream migration

1. При обновлении с `main` выполните `npx nx run api:db:migrate` для RBAC Action `0010` и Knowledge Source `0002`. Схема и миграции Order совпадают с `main`. Перенос данных из промежуточных версий этой ветки не требуется.
2. Замените `Form.requestCreate` на `api.crmModuleFromRequestCreate` из SDK Subject. Передавайте JWT, ID текущего Subject, ID формы и `data: { submissionId, steps }`. Загрузите разрешение маршрута с обоими ID через `npx nx run api:db:seed`. Перед удалением старых разрешений проверьте связи с ролями и тарифами.
3. Вместо `ADMIN_EMAILS` настройте роль `admin`, контакты Identity и [шаблоны email и Telegram](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-213/libs/modules/rbac/models/subject/README.md). Для форм воронки магазина получателями остаются его владелец и CRM-менеджеры.
4. Включите `rbac-module-subjects-check` для обработки заказов и очистки, а также `notification-module-topics-send-all` для очереди уведомлений. В переопределениях Startup сохраняйте исходные идентификаторы операций и прогресс каждого получателя. Сверяйте неизвестные результаты платежей с провайдером.
5. Проверьте Consistency и [повторы на двух API](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-213/apps/api/README.md#testing-retries-across-api-processes). Сверьте число заказов, проводок, уведомлений и вложений при повторе и при новом ID. Проверьте наследуемые и переопределённые варианты Startup и граф Nx.

## Notes

При откате публикации индекса повторное вычисление эмбеддингов может оплачиваться повторно. Если транзакция успела завершиться, обычная индексация пропускает опубликованную версию. При одновременной смене аватара файл без связи с профилем может сохраниться, поскольку на него могут ссылаться другие объекты.

**Для журнала изменений.** После исправления настроек можно возобновить операции с подтверждённым отказом. При повторной обработке заказов и заявок CRM сервис учитывает уже поставленные в очередь уведомления.
