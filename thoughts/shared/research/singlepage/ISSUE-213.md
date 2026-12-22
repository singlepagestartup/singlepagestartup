---
date: 2026-07-21T22:00:53+03:00
researcher: flakecode
git_commit: 254fb0b67620ab6c4fd6b57c0f57ce2838bc84a7
branch: main
repository: singlepagestartup
topic: "Make cross-module operations concurrency-safe and idempotent"
tags: [research, concurrency, idempotency, ecommerce, billing, agent, notification, knowledge, social, oauth, file-storage, crm]
status: complete
last_updated: 2026-12-17
last_updated_by: flakecode
---

# Research: Make cross-module operations concurrency-safe and idempotent

**Date**: 2026-07-21T22:00:53+03:00
**Researcher**: flakecode
**Git Commit**: 254fb0b67620ab6c4fd6b57c0f57ce2838bc84a7
**Branch**: main
**Repository**: singlepagestartup

## Research Question

Document the current transaction, identity, state-transition, and external-side-effect boundaries for issue #213 across ecommerce cart/checkout, Billing providers and balances, Agent/OpenRouter/Telegram work, notifications, cron, audio transcription, Knowledge indexing, Social ingestion/thread/avatar lifecycle, OAuth, File Storage, and CRM. Distinguish the concurrency work already delivered by issue #211 from the broader behavior that still exists today, and preserve the repository's current dependency direction.

## Summary

### Проверка перед планированием · 17 декабря 2026

**Версия** — `main`, `37c2efd385ee2a3f7deb00a59dcb0a8aecd3cdb7`. [Задача #213](https://github.com/singlepagestartup/singlepagestartup/issues/213) объединяет три разных сбоя. Часть связанных записей может не сохраниться. Два исполнителя могут одновременно принять одну работу. Наконец, внешний сервис может выполнить запрос, а SPS потеряет ответ. Транзакция PostgreSQL решает первую проблему. Для второй требуется единственный исполнитель одной операции. Для третьей нужно знать, какой результат уже принят внешним сервисом.

Состояние кода изменилось с июля. Зафиксированные тогда корзина без валюты, ошибка `/start` и пять ответов Help относятся к прежней установке. Причина каждого из этих наблюдений по текущему коду не установлена. Случай повторного списания в материалах задачи не подтверждён.

#### Покупка и оплата

- [Создание корзины](https://github.com/singlepagestartup/singlepagestartup/blob/73d54e8c3a0a29c642076539169e4f0242f9a26c/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/create.ts#L106) под [блокировкой Subject](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/repository.ts#L2187) записывает заказ и его связи в одной транзакции. [Поиск дубля](https://github.com/singlepagestartup/singlepagestartup/blob/73d54e8c3a0a29c642076539169e4f0242f9a26c/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/find-open-cart-order-with-product.ts#L43) различает основные строки по покупателю, товару и предложению в `cart/new`, исключая тестовые заказы магазина. Изменение и удаление повторно проверяют владельца и состояние под блокировками ([mutate-cart.ts](https://github.com/singlepagestartup/singlepagestartup/blob/73d54e8c3a0a29c642076539169e4f0242f9a26c/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/mutate-cart.ts#L106)). При [удалении корзины](https://github.com/singlepagestartup/singlepagestartup/blob/73d54e8c3a0a29c642076539169e4f0242f9a26c/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/mutate-cart.ts#L180) удаляется и строка заказа. С июля общий механизм блокировок заменили локальные транзакционные блокировки PostgreSQL в репозиториях.
- [Прямая покупка](https://github.com/singlepagestartup/singlepagestartup/blob/73d54e8c3a0a29c642076539169e4f0242f9a26c/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/product/checkout.ts#L187) сначала создаёт корзину, затем оформляет заказ по полученному ID. [Схема запроса](../../../../libs/modules/rbac/models/subject/sdk/model/src/lib/ecommerce-product-purchase.ts#L35) не содержит ключа покупки. Клиент создаёт [requestId](../../../../libs/modules/rbac/models/subject/sdk/client/src/lib/singlepage/ecommerce-module/product/checkout.ts#L72) для журнала после ответа. Если первая операция сохранила только корзину, повтор встретит конфликт. Когда заказ уже перешёл в историю, фильтр открытой корзины его пропустит. Повтор покупки обычного товара может создать второй заказ. Этот вывод следует из кода.
- [Оформление по ID заказов](https://github.com/singlepagestartup/singlepagestartup/blob/73d54e8c3a0a29c642076539169e4f0242f9a26c/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/checkout.ts#L1019) сохраняет `history/paying`, платёжные попытки, валюты, резервы и `prepared` до вызова провайдера. [Billing](../../../../libs/modules/billing/models/payment-intent/backend/app/api/src/lib/service/singlepage/checkout-dispatch.ts#L104) условно переводит конкретную попытку в `dispatching`. [Повтор](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/payment-dispatch.ts#L74) возвращает подходящий счёт либо конфликт при неизвестном результате. [Подтверждение платежа](https://github.com/singlepagestartup/singlepagestartup/blob/73d54e8c3a0a29c642076539169e4f0242f9a26c/libs/modules/billing/models/payment-intent/backend/app/api/src/lib/service/singlepage/settlement.ts#L57) и [исполнение заказа](https://github.com/singlepagestartup/singlepagestartup/blob/254fb0b67620ab6c4fd6b57c0f57ce2838bc84a7/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/proceed.ts#L637) используют блокировки базы. Регистрация [наблюдателей](https://github.com/singlepagestartup/singlepagestartup/blob/73d54e8c3a0a29c642076539169e4f0242f9a26c/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/checkout.ts#L1520) и [оповещение](https://github.com/singlepagestartup/singlepagestartup/blob/254fb0b67620ab6c4fd6b57c0f57ce2838bc84a7/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/proceed.ts#L658) идут отдельно. Сбой после фиксации заказа может оставить его без оповещения.
- [Stripe](../../../../libs/modules/billing/models/payment-intent/backend/app/api/src/lib/service/singlepage/index.ts#L1547) получает ключ от PaymentIntent для подписки и сессии. [CloudPayments](../../../../libs/modules/billing/models/payment-intent/backend/app/api/src/lib/service/singlepage/cloudpayments.ts#L209) получает ID счёта в `JsonData`. В заголовках `/orders/create` нет `X-Request-ID`. [Документация CloudPayments](https://developers.cloudpayments.ru/) указывает срок хранения результата один час. [Stripe описывает отдельные правила для версий API](https://docs.stripe.com/api/idempotent_requests). Наличие ключа у провайдера не связывает два разных локальных PaymentIntent.

#### Баланс и платные запросы

- Коммит `9423b904b3` удалил прежние балансы Subject и пилотные начисления. Истечение подписки сохраняет деньги в [кошельке](https://github.com/singlepagestartup/singlepagestartup/blob/73d54e8c3a0a29c642076539169e4f0242f9a26c/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/proceed.integration.spec.ts#L64). [Billing Transaction](https://github.com/singlepagestartup/singlepagestartup/blob/73d54e8c3a0a29c642076539169e4f0242f9a26c/libs/modules/billing/models/transaction/backend/app/api/src/lib/service/singlepage/wallet-posting.ts#L204) сверяет ключ и условия операции, [изменяет сумму через SQL](../../../../libs/modules/billing/relations/wallets-to-currencies/backend/app/api/src/lib/repository.ts#L79) и записывает проводку. [Пополнение](https://github.com/singlepagestartup/singlepagestartup/blob/254fb0b67620ab6c4fd6b57c0f57ce2838bc84a7/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/proceed.ts#L832) использует отметку распределения и ключ `wallet-deposit:<orderLineId>`.
- Платные запросы проходят через [RBAC Execution](../../../../libs/modules/rbac/models/execution/backend/app/api/src/lib/service/singlepage/index.ts#L877) и [WorkLedger](https://github.com/singlepagestartup/singlepagestartup/blob/73d54e8c3a0a29c642076539169e4f0242f9a26c/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/billing/work-ledger.ts#L592). Повтор события на том же шаге находит исполнение. При неизвестном результате резерв остаётся до [сверки](../../../../libs/modules/rbac/models/execution/backend/app/api/src/lib/service/singlepage/index.ts#L3094). По внешнему ID OpenRouter можно получить [расход](../../../../libs/shared/third-parties/src/lib/open-router/work-request.ts#L866), но потерянный текст ответа из него не восстановить. [Название Telegram-темы](https://github.com/singlepagestartup/singlepagestartup/blob/254fb0b67620ab6c4fd6b57c0f57ce2838bc84a7/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/telegram/bootstrap.ts#L412) генерируется отдельно. Для части вложений [оценка токенов](../../../../libs/modules/rbac/models/execution/backend/app/api/src/lib/service/singlepage/index.ts#L1675) обращается к [OpenAI](../../../../libs/shared/third-parties/src/lib/open-router/work-request.ts#L512) внутри транзакции подготовки.

#### Сообщения и фоновые операции

- [Telegram](https://core.telegram.org/bots/api#update) передаёт `update_id` для распознавания повторов. В групповом чате [адаптер](../../../../apps/telegram/src/lib/telegram-bot.ts#L2188) может создать тему команды до записи сообщения. В существующей теме [поиск](https://github.com/singlepagestartup/singlepagestartup/blob/254fb0b67620ab6c4fd6b57c0f57ce2838bc84a7/libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/social-module/profile/find-by-id/chat/find-by-id/message/create.ts#L292) предшествует [транзакции записи](https://github.com/singlepagestartup/singlepagestartup/blob/254fb0b67620ab6c4fd6b57c0f57ce2838bc84a7/libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/social-module/profile/find-by-id/chat/find-by-id/message/create.ts#L462). Два одновременных запроса могут создать разные ID. [Agent](https://github.com/singlepagestartup/singlepagestartup/blob/73d54e8c3a0a29c642076539169e4f0242f9a26c/libs/modules/agent/models/agent/backend/app/api/src/lib/service/singlepage/telegram-message.ts#L226) различает их как две работы. У [кнопок](https://github.com/singlepagestartup/singlepagestartup/blob/73d54e8c3a0a29c642076539169e4f0242f9a26c/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/telegram/buttons.ts#L195) есть отдельная защита по callback. В [обычном веб-чате](https://github.com/singlepagestartup/singlepagestartup/blob/73d54e8c3a0a29c642076539169e4f0242f9a26c/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/chat/attachments.ts#L47) поиск повторяется под блокировкой.
- [Broadcast](../../../../libs/modules/broadcast/models/channel/README.md#worker-queues) хранит ключ задания и временное право на выполнение. [Cron](../../../../libs/modules/agent/models/agent/README.md#L47) продлевает это право. [Notification](../../../../libs/modules/notification/models/notification/backend/app/api/src/lib/service/singlepage/delivery/index.ts#L81) запоминает подтверждённые части по ID уведомления. Между отправкой и сохранением подтверждения остаётся [риск повторной доставки](../../../../libs/modules/notification/models/notification/README.md#L98). [Аудиосервис](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/chat/audio-transcription.ts#L124) ставит `processing` и запускает фоновый вызов без сохраняемого задания. Выход процесса до создания Action может прервать возобновление диалога.
- [Основная тема](https://github.com/singlepagestartup/singlepagestartup/blob/254fb0b67620ab6c4fd6b57c0f57ce2838bc84a7/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/chat/lifecycle.ts#L307) и её связь для существующего чата создаются двумя вызовами. [Индекс](../../../../libs/modules/social/relations/chats-to-threads/backend/repository/database/src/lib/constraints/singlepage.ts#L18) защищает связь, поэтому конфликт может оставить отдельную тему. [Аватар](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/profile/avatar.ts#L137) заменяется по ранее прочитанному списку. Две замены могут сохранить обе новые связи.

#### Остальные операции

- [OAuth](https://github.com/singlepagestartup/singlepagestartup/blob/73d54e8c3a0a29c642076539169e4f0242f9a26c/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/oauth/utils.ts#L117) погашает state и код обмена через [один условный UPDATE](../../../../libs/shared/backend/api/src/lib/repository/database/index.ts#L534) с проверкой `consumedAt IS NULL`. Проигравший запрос не получает токен.
- [Форма через Subject](https://github.com/singlepagestartup/singlepagestartup/blob/73d54e8c3a0a29c642076539169e4f0242f9a26c/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/crm/form/request.ts#L29) различает отправки по Subject, Form и `submissionId`. [CRM Form.submit](../../../../libs/modules/crm/models/form/backend/app/api/src/lib/service/singlepage/index.ts#L21) создаёт заявку со связью в транзакции, сверяет содержимое при повторе. [Прямой POST формы](../../../../libs/modules/crm/models/form/backend/app/api/src/lib/controller/singlepage/request/create.ts#L47) по-прежнему отдельно создаёт заявку, связь и уведомления. Маршрут зарегистрирован и доступен через SDK при наличии прав.
- [File Storage](../../../../libs/modules/file-storage/models/file/backend/app/api/src/lib/controller/singlepage/create/index.ts#L62) загружает объект перед записью File. [Замена](../../../../libs/modules/file-storage/models/file/backend/app/api/src/lib/controller/singlepage/update/index.ts#L39) удаляет предыдущий объект после записи нового пути. [Удаление](../../../../libs/modules/file-storage/models/file/backend/app/api/src/lib/service/singlepage/index.ts#L660) убирает байты до строки. Сбой между вызовами может оставить лишний объект или ссылку на удалённые байты.
- [Knowledge Source](../../../../libs/modules/knowledge/models/source/backend/app/api/src/lib/service/singlepage/index.ts#L368) сверяет хеш под блокировкой и публикует фрагменты в транзакции. [Индексатор](../../../../libs/modules/knowledge/backend/app/api/src/lib/indexer/index.ts#L210) объединяет вычисления одной версии только внутри процесса. [Обновление с вложениями](../../../../libs/modules/knowledge/backend/app/api/src/lib/service/singlepage/index.ts#L146) может ждать анализа и вычисления векторов внутри открытой транзакции.

#### Границы проверки

Проверка `npm run check:module-dependencies` на исходном `main` выявила пять импортов входящих связей. Четыре относятся к Billing Transaction и `invoices-to-transactions`, один к RBAC Execution и `subjects-to-executions`. Это нарушения [контракта владения](../../../../.agents/contracts/engineering/module-dependencies.md), сами по себе они не доказывают цикл исполнения. История изменений отражена в [#258](ISSUE-258.md), [#418](ISSUE-418.md) и [#448](ISSUE-448.md). Результаты запусков и ограничения проверки приведены в [журнале #213](../../processes/singlepage/ISSUE-213.md).

### Исторический срез от 21 июля 2026

Оставшаяся часть документа описывает `254fb0b676` и сентябрьское уточнение. При расхождениях для планирования применяется проверка от 17 декабря выше.

> **Verification note (2026-09-18, `main` at `29370bcbf8`).** The advisory-lock primitives described below were removed on 2026-07-22 by `e0273194c8` ("fix(data): enforce natural keys without runtime locks"), one day after this document was written. `libs/shared/backend/database/config/src/lib/advisory-lock.ts` no longer exists, Telegram bootstrap and free-subscription provisioning run without application or advisory locks, and `libs/modules/rbac/README.md:107-113` documents constraint-only enforcement through permanent unique indexes. The natural-key constraints and the transactional duplicate repair from #211 remain (removal tracked by #216). Read every mention of advisory locks in this document as historical context; the planning phase starts from the constraint-only baseline.

Issue #211 already established three durable concurrency mechanisms in the live repository: PostgreSQL natural-key constraints for RBAC grants, transactionally checked duplicate repair, and namespaced PostgreSQL advisory locks for Telegram bootstrap and free-subscription provisioning. The Telegram adapter now respects `shouldCheckoutFreeSubscription`, and real PostgreSQL tests cover equal-key lock serialization and concurrent Knowledge-grant convergence (`libs/shared/backend/database/config/src/lib/advisory-lock.ts:30-54`, `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/telegram/bootstrap.ts:1726-1734`, `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/telegram/checkout-free-subscription.ts:131-145`).

The remaining issue-213 scope has a different runtime shape. Cart creation and direct product checkout build order graphs with separate SDK writes; checkout replaces payment-intent relations, invokes the Billing provider, and only then publishes `paying`; order lifecycle processing uses a process-local `Set`; and balance top-up, reset, precharge, and settlement read a stored amount, calculate a replacement value in application code, and issue a generic update. These paths do not open one database transaction or use conditional state transitions in the inspected entry points (`libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/ecommerce-module/order/create.ts:157-351`, `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/checkout.ts:408-804`, `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/proceed.ts:129-441`, `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/billing/route.ts:269-392`).

Provider and background-work flows persist useful status, action, message, and Broadcast records, but the inspected paths do not claim a stable operation before the external effect. Payment providers, OpenRouter automatic replies, notification delivery, cron, and audio transcription all perform provider or background work between independently persisted reads/writes. The targeted repository search found no `Idempotency-Key` use and no operation-attempt, inbox, outbox, or lease table in these flows.

Knowledge indexing uses content hashes, a unique source `originalPath`, and skip behavior for already indexed content. When work proceeds, embeddings are requested before the source/chunk graph is replaced through separate operations. Social source-message dedupe, fallback-thread creation, avatar replacement, OAuth consumption, File Storage lifecycle, and CRM submissions likewise use sequential checks and SDK/controller calls rather than one aggregate transaction or atomic claim.

The post-implementation audit appended to issue #211 is still a valid baseline for issue #213. Commit `92a7ab65af`, which recorded that audit and created issue #213, is an ancestor of the current `HEAD`; `git diff --stat 92a7ab65af..HEAD` is empty. Live-code spot checks and parallel focused traces verified the audit's load-bearing claims. The only superseded audit items are the older pre-implementation statements about Telegram ignoring `shouldCheckoutFreeSubscription` and free-subscription provisioning lacking cross-process serialization; PR #212/merge #214 now cover those paths.

## Detailed Findings

### Research baseline and already-delivered issue #211 boundary

- The current branch is `main` at merge commit `254fb0b67620ab6c4fd6b57c0f57ce2838bc84a7`. That merge includes the issue-211 implementation and the follow-up audit that produced issue #213.
- `withPostgresAdvisoryLock` reserves one PostgreSQL connection, locks `hashtextextended(namespace:key, 0)`, executes the callback, unlocks, and releases the connection (`libs/shared/backend/database/config/src/lib/advisory-lock.ts:4-55`).
- Telegram bootstrap executes its multi-repository initialization under namespace `rbac:telegram-bootstrap`, keyed by Telegram `fromId` (`libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/telegram/bootstrap.ts:1719-1734`).
- Free-subscription provisioning executes its active/prior-order recheck and checkout decision under namespace `rbac:telegram-free-subscription`, keyed by subject id (`libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/telegram/checkout-free-subscription.ts:116-145`).
- PostgreSQL enforces RBAC permission `(type, method, path)`, role-permission `(roleId, permissionId)`, and subject-role `(subjectId, roleId)` identities (`libs/modules/rbac/models/permission/backend/repository/database/src/lib/constraints/singlepage.ts:8-18`, `libs/modules/rbac/relations/roles-to-permissions/backend/repository/database/src/lib/constraints/singlepage.ts:8-17`, `libs/modules/rbac/relations/subjects-to-roles/backend/repository/database/src/lib/constraints/singlepage.ts:8-17`).
- The RBAC repair operation locks the three grant tables, rewrites duplicate references, removes equivalent duplicates, and verifies the result inside one PostgreSQL transaction (`libs/modules/rbac/backend/repository/database/src/lib/natural-key-repair.ts:238-400`).
- `SocialProfileKnowledgeAccessService.ensureEntity()` retains find/create/re-read conflict recovery, and the integration suite runs two real concurrent `ensure()` calls against PostgreSQL-backed repositories (`libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/profile/knowledge/access.ts:69-120`, `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/profile/knowledge/access.integration.spec.ts:68-192`).
- The Telegram adapter now calls free-subscription checkout only when bootstrap returns `shouldCheckoutFreeSubscription=true` (`apps/telegram/src/lib/telegram-bot.ts:860-889`).

### Ecommerce cart aggregate and owner-facing mutations

- Cart creation resolves product, store, and currency data, then reads order-product, subject-order, `new` order, store-order, and order-currency relations to detect an existing cart (`libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/ecommerce-module/order/create.ts:30-269`).
- The store portion of that lookup filters `storesToOrders.storeId` with the subject path variable `id`, not the resolved `storeId` variable (`order/create.ts:223-244`).
- A successful create performs five sequential SDK writes: order, subject-order relation, order-product relation, store-order relation, and order-currency relation (`order/create.ts:276-351`).
- The current ticket baseline records an existing `new` cart with subject/product/store relations but no currency relation. The research phase reused that read-only database observation from issue #211 and did not mutate the cart.
- Direct product checkout creates the same five-record order graph on every invocation before delegating to shared order checkout (`libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/ecommerce-module/product/id/checkout.ts:153-220`).
- Order update authenticates the subject path, loads the order, checks `status === "new"`, and forwards the payload to the generic order update (`libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/ecommerce-module/order/id/update.ts:44-90`).
- Order delete performs the same status check, deletes order-product relations, and deletes the order (`libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/ecommerce-module/order/id/delete.ts:52-113`).
- Those update/delete handlers do not query the subject-order relation while processing the supplied order id.

### Checkout, payment-intent assembly, and provider ordering

- Existing-order checkout patches each order comment and then delegates to `ecommerceOrderCheckout` (`libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/ecommerce-module/order/checkout.ts:46-123`).
- The checkout service loads the order/product/attribute/currency graph, deletes existing order-payment-intent relations, evaluates subscription conflicts, groups payment intents, and creates or updates payment intents and their relations (`libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/checkout.ts:81-707`).
- Provider dispatch occurs before order state publication. After `billingModulePaymentIntentApi.provider(...)` returns, checkout reloads each order, updates it to `paying`, and enqueues follow-up observer messages (`checkout.ts:709-804`).
- Billing provider dispatch creates the payment-intent-to-currency relation before it validates the provider branch (`libs/modules/billing/models/payment-intent/backend/app/api/src/lib/controller/singlepage/provider/index.ts:42-91`).
- Telegram Star creates an `open` local invoice, calls `bot.api.sendInvoice(...)`, then creates the payment-intent-to-invoice relation (`libs/modules/billing/models/payment-intent/backend/app/api/src/lib/service/singlepage/telegram-star.ts:51-87`).
- CloudPayments creates an `open` local invoice, calls the external orders endpoint, updates the invoice with provider data, then creates the payment-intent-to-invoice relation (`libs/modules/billing/models/payment-intent/backend/app/api/src/lib/service/singlepage/cloudpayments.ts:81-187`).
- Telegram Star webhook handling returns success without repeating its callback when the invoice is already paid with the same Telegram charge (`telegram-star.ts:89-159`). CloudPayments verifies HMAC, resolves `invoiceId`, updates a completed invoice, and invokes the shared callback (`cloudpayments.ts:188-261`).
- `updatePaymentIntentStatus()` loads payment intents related to the invoice and updates enough eligible rows to `succeeded` until the invoice amount is exhausted (`libs/modules/billing/models/payment-intent/backend/app/api/src/lib/service/singlepage/index.ts:64-140`).
- The inspected order-currency, order-payment-intent, payment-intent-currency, payment-intent-invoice, subject-order, and subject-currency relation schemas expose primary-key identity without pairwise unique constraints in their schema definitions.

### Order lifecycle and balance storage

- The scheduled order check scans bounded `paying`, `delivering`, and `requested_cancelation` orders and invokes the ecommerce order check endpoint for each (`libs/modules/agent/models/agent/backend/app/api/src/lib/controller/singlepage/ecommerce-module/order/check.ts:8-65`).
- The ecommerce check controller reads current order/payment/invoice state and updates order statuses through generic SDK calls (`libs/modules/ecommerce/models/order/backend/app/api/src/lib/controller/singlepage/find-by-id/check/index.ts:97-398`).
- RBAC `proceed` scans `paid`, `delivering`, `delivered`, and `canceling` orders and uses `processingOrderIds`, a process-local `Set`, to skip re-entry within that service instance (`libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/proceed.ts:52-92`, `proceed.ts:129`, `proceed.ts:265-270`, `proceed.ts:440-441`).
- Paid-order processing grants roles, derives top-up currencies, creates or updates subject-currency rows, changes the order status, and creates notifications through sequential SDK calls (`proceed.ts:446-784`).
- Top-up reads the current subject-currency relation, parses its string amount, calculates a new value, and writes the replacement amount; it creates the relation when none exists (`proceed.ts:686-746`).
- Delivered and canceling paths zero subject-currency balances with generic updates. Delivered subscriptions may create a successor Telegram Star checkout after completing the current order (`proceed.ts:354-430`, `proceed.ts:786-1016`).
- Route billing's `applyBillingDelta()` also reads a relation amount, parses it, calculates `currentAmount - deltaAmount`, and sends a generic update (`libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/billing/route.ts:269-290`). `execute()` uses that helper for precharge and `settle()` reuses it for refund or additional debit (`route.ts:292-392`).
- The billing controller keeps a request-local usage ledger and persists its summary in final-message metadata, but the balance mutation itself is application-level read/modify/write rather than an SQL arithmetic expression (`libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/social-module/profile/find-by-id/chat/find-by-id/message/react-by-openrouter.ts:541-624`, `react-by-openrouter.ts:1656-1796`).

### Agent, OpenRouter, Telegram event dispatch, and audio transcription

- Actions Logger creates an RBAC action after a successful request, links it to the subject, and calls the Agent Telegram handler from an asynchronous fire-and-forget block (`libs/middlewares/src/lib/actions-logger/index.ts:110-199`).
- The Agent handler reloads persisted message/action data and dispatches automatic replies; completed audio-transcription actions re-enter the same message-dispatch path (`libs/modules/agent/models/agent/backend/app/api/src/lib/controller/singlepage/telegram/bot.ts:84-158`, `telegram/bot.ts:358-462`).
- Agent signs a JWT for the subject behind the triggering message and calls the RBAC `react-by/openrouter` endpoint with the trigger message, chat, source profile, and replying profile identifiers (`libs/modules/agent/models/agent/backend/app/api/src/lib/service/singlepage/index.ts:2426-2455`).
- The OpenRouter controller validates the persisted graph, creates a status message, updates it through execution phases, performs model/tool/provider work, settles the request-local billing ledger, and creates the final assistant message (`libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/social-module/profile/find-by-id/chat/find-by-id/message/react-by-openrouter.ts:990-1044`, `react-by-openrouter.ts:1309-1796`).
- AI tool execution has a durable Social action reporter that creates one action for that invocation and updates it through lifecycle stages (`libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/profile/ai/execution-action.ts:150-216`). The inspected automatic-reply entry path does not look up or claim an existing operation keyed by trigger message and replying profile before starting the invocation.
- The Agent conversation store serializes assistant-editor state in a process-local `Map`; it is not used as the automatic-reply claim boundary (`libs/modules/agent/models/agent/backend/app/api/src/lib/service/singlepage/telegram-conversation-store.ts:8-55`).
- Audio transcription checks message metadata, writes `audioTranscription.status = "processing"`, and starts an unawaited `transcribeMessage()` task (`libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/social-module/profile/find-by-id/chat/find-by-id/message/audio-transcription.ts:81-136`).
- The background task calls OpenAI transcription, updates the message to `completed`, optionally renames the fallback thread, and creates a completion action (`audio-transcription.ts:139-250`).

### Notification and cron work records

- Notification creation callers create a notification row, template relation, topic relation, and then optionally call send. RBAC notify and CRM form submission are current examples (`libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/notify.ts:180-220`, `libs/modules/crm/models/form/backend/app/api/src/lib/controller/singlepage/request/create.ts:132-180`).
- Notification `send()` reloads the row, skips expired/future/non-`new` rows, loads templates, and invokes the email or Telegram provider (`libs/modules/notification/models/notification/backend/app/api/src/lib/service/singlepage/index.ts:1037-1157`).
- Provider delivery occurs before the notification is updated with provider `sourceSystemId` and `status: "sent"` (`notification service/index.ts:660-1007`). The notification schema stores `sourceSystemId` without a unique constraint (`libs/modules/notification/models/notification/backend/repository/database/src/lib/fields/singlepage.ts:4-24`).
- Topic-wide sending reloads related notifications, checks `status === "new"`, and calls the send endpoint one row at a time (`libs/modules/notification/models/topic/backend/app/api/src/lib/controller/singlepage/send-all/index.ts:21-54`).
- Agent cron stores execution markers as Broadcast messages on channel `cron`. It reads and sorts prior messages, skips a recent marker without `result`, deletes older markers best-effort, publishes a new running marker, calls the agent endpoint, and then publishes a result marker (`libs/modules/agent/models/agent/backend/app/api/src/lib/controller/singlepage/cron.ts:27-226`).
- The Broadcast marker check and the later running-marker write are separate operations.

### Knowledge indexing and revision state

- Reindex enters through generic or RBAC-scoped routes and delegates to `KnowledgeService.reindexDocument()` and the same `KnowledgeIndexer` (`libs/modules/knowledge/backend/app/api/src/lib/app.ts:101-117`, `libs/modules/knowledge/backend/app/api/src/lib/service.ts:252-264`).
- A document-derived source uses `originalPath = knowledge-document:<documentId>`. The source table declares `originalPath` unique (`libs/modules/knowledge/backend/app/api/src/lib/repository.ts:309-310`, `libs/modules/knowledge/models/source/backend/repository/database/src/lib/fields/singlepage.ts:24-26`).
- The indexer hashes normalized content and skips embedding when both the source and document already have the same indexed hash (`libs/modules/knowledge/backend/app/api/src/lib/indexer/index.ts:81-125`).
- When work proceeds, the ordering is external `embedMany`, source upsert, optional source-file relation, deletion of current source-chunk relations/orphans, insertion of replacement chunks/relations, then document metadata update (`indexer/index.ts:140-184`).
- `upsertSource()` is a find-by-`originalPath` followed by either update or insert (`libs/modules/knowledge/backend/app/api/src/lib/repository.ts:313-349`). Document import elsewhere uses `INSERT ... ON CONFLICT (slug) DO UPDATE` (`repository.ts:917-960`).
- The source/chunk replacement methods are separate database operations in the inspected repository, and the indexer does not persist a document revision claim before the embedding call.

### Social ingestion, thread, and avatar lifecycle

- Social message creation treats `sourceSystemId` as an optional dedupe input, searches within the current chat/thread route, and returns the existing row with action logging skipped when it finds one (`libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/social-module/profile/find-by-id/chat/find-by-id/message/create.ts:122-140`, `message/create.ts:608-733`).
- A new message is created before chat-message, thread-message, profile-message, file, and notification work is completed (`message/create.ts:149-345`). The Social message table stores `sourceSystemId` as a nullable text field without a unique constraint (`libs/modules/social/models/message/backend/repository/database/src/lib/fields/singlepage.ts:3-18`).
- `ensureDefaultThreadForChat()` reads linked threads, returns the deterministically earliest relation when present, or creates a thread and then a chat-thread relation (`libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/chat/lifecycle.ts:209-327`).
- Avatar replacement reads current profile-file relations, reuses an existing target relation when found, otherwise creates the new relation and then deletes the previously loaded stale relations (`libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/avatar/update.ts:41-203`).
- The generic profile-file relation has no avatar discriminator in the inspected relation schema; the avatar route assigns avatar meaning through this orchestration path.

### OAuth, File Storage, and CRM

- OAuth start creates an RBAC action with `type: "oauth-state"` and `consumedAt: null`, optionally links it to the source subject, and returns the action id as provider state (`libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/oauth/start.ts:64-145`).
- Callback loads the state action, checks payload type, expiry, and `consumedAt`, then issues a generic action update that writes the timestamp before continuing (`libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/oauth/callback.ts:78-140`).
- Exchange performs the same read/check/generic-update sequence for `oauth-exchange` before loading the subject and signing tokens (`libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/oauth/exchange.ts:50-148`).
- These consumption updates do not include an expected-unconsumed predicate in the inspected SDK call; `consumedAt` is persisted state, not a conditional database claim in this path.
- File create uploads the object before creating the file row. File update uploads the replacement, updates the row, and then deletes the old object. File delete removes the object before deleting the row (`libs/modules/file-storage/models/file/backend/app/api/src/lib/controller/singlepage/create/index.ts:17-129`, `update/index.ts:17-142`, `delete/index.ts:15-37`).
- File Storage's model service is a generic CRUD service wrapper (`libs/modules/file-storage/models/file/backend/app/api/src/lib/service/index.ts:1-26`).
- CRM form submission creates the request row, creates the form-request relation, then creates and sends admin notifications through independent SDK calls (`libs/modules/crm/models/form/backend/app/api/src/lib/controller/singlepage/request/create.ts:19-180`).
- The CRM request model contains the submitted payload but no caller-supplied submission/idempotency identifier in its documented fields (`libs/modules/crm/models/request/README.md:5-14`).

### Existing test coverage

- Real concurrency coverage exists for PostgreSQL advisory locks, RBAC natural-key repair, RBAC Knowledge grant convergence, and serialized Telegram free-subscription provisioning (`libs/shared/backend/database/config/src/lib/advisory-lock.integration.spec.ts:1-151`, `libs/modules/rbac/backend/repository/database/src/lib/natural-key-repair.integration.spec.ts:1-199`, `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/profile/knowledge/access.integration.spec.ts:68-192`, `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/telegram/checkout-free-subscription.spec.ts:271-322`).
- Checkout tests cover subscription validation, provider failure propagation, payment-intent grouping, observer scheduling, and later `paying` publication (`libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/checkout.spec.ts:320-524`).
- Proceed tests cover bounded/scoped queries, the process-local in-progress skip, and delivered-subscription behavior (`libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/proceed.spec.ts:115-429`).
- Billing route tests cover precharge and settlement calculations through the current read/update service contract (`libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/billing/route.spec.ts:77-216`).
- Notification tests cover missing, expired, valid, blocked-recipient, and attachment-delivery paths (`libs/modules/notification/models/notification/backend/app/api/src/lib/service/singlepage/index.spec.ts:85-454`).
- Knowledge tests cover hash skips, metadata healing, indexing, and repository upserts; no concurrency-specific reindex spec was located (`libs/modules/knowledge/backend/app/api/src/lib/indexer/index.spec.ts:11-132`, `libs/modules/knowledge/backend/app/api/src/lib/repository.spec.ts:108-220`).
- No concurrent cart/create, order checkout/provider dispatch, order proceed, OpenRouter duplicate-dispatch, notification send, cron, audio-transcription, Social message/default-thread/avatar, OAuth consumption, File Storage lifecycle, or CRM submission test was located by the targeted test search.

## Code References

- `libs/shared/backend/database/config/src/lib/advisory-lock.ts:30-54` - existing cross-process advisory-lock helper.
- `libs/modules/rbac/backend/repository/database/src/lib/natural-key-repair.ts:238-400` - existing transactional RBAC repair.
- `libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/ecommerce-module/order/create.ts:157-351` - cart duplicate reads and five independent writes.
- `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/checkout.ts:408-804` - payment-intent replacement, provider call, and later order status update.
- `libs/modules/billing/models/payment-intent/backend/app/api/src/lib/controller/singlepage/provider/index.ts:42-169` - provider dispatch and zero-amount branch.
- `libs/modules/billing/models/payment-intent/backend/app/api/src/lib/service/singlepage/telegram-star.ts:51-159` - Telegram invoice creation and webhook handling.
- `libs/modules/billing/models/payment-intent/backend/app/api/src/lib/service/singlepage/cloudpayments.ts:81-261` - CloudPayments invoice/external-order lifecycle.
- `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/proceed.ts:129-1016` - process-local guard, balance/order/renewal side effects.
- `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/billing/route.ts:167-392` - balance lookup, precharge, and settlement.
- `libs/middlewares/src/lib/actions-logger/index.ts:110-199` - persisted action plus fire-and-forget Agent dispatch.
- `libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/social-module/profile/find-by-id/chat/find-by-id/message/react-by-openrouter.ts:990-1796` - OpenRouter status, provider, settlement, and final-message flow.
- `libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/social-module/profile/find-by-id/chat/find-by-id/message/audio-transcription.ts:81-250` - transcription check, status update, provider call, and completion action.
- `libs/modules/agent/models/agent/backend/app/api/src/lib/controller/singlepage/cron.ts:27-226` - Broadcast-backed cron state.
- `libs/modules/notification/models/notification/backend/app/api/src/lib/service/singlepage/index.ts:660-1157` - provider delivery and notification state.
- `libs/modules/knowledge/backend/app/api/src/lib/indexer/index.ts:81-184` - hash check, embedding, derived graph replacement.
- `libs/modules/knowledge/backend/app/api/src/lib/repository.ts:313-365` - source upsert and chunk relation cleanup.
- `libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/social-module/profile/find-by-id/chat/find-by-id/message/create.ts:122-345` - source-message dedupe and graph creation.
- `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/chat/lifecycle.ts:209-327` - fallback-thread resolution/creation.
- `libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/avatar/update.ts:41-203` - avatar relation replacement.
- `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/oauth/callback.ts:78-140` - OAuth state consumption.
- `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/oauth/exchange.ts:50-148` - exchange-code consumption.
- `libs/modules/file-storage/models/file/backend/app/api/src/lib/controller/singlepage/create/index.ts:17-129` - storage-before-row create.
- `libs/modules/file-storage/models/file/backend/app/api/src/lib/controller/singlepage/update/index.ts:17-142` - upload/update/old-object delete ordering.
- `libs/modules/file-storage/models/file/backend/app/api/src/lib/controller/singlepage/delete/index.ts:15-37` - object-before-row delete.
- `libs/modules/crm/models/form/backend/app/api/src/lib/controller/singlepage/request/create.ts:19-180` - request/relation/notification sequence.

## Architecture Documentation

The root and module documentation place authenticated cart/product behavior in RBAC subject orchestration while ecommerce owns the reusable domain models and relations (`README.md:285-289`, `libs/modules/ecommerce/README.md:5-12`, `libs/modules/rbac/models/subject/README.md:5-11`). RBAC subject services/controllers therefore compose ecommerce, Billing, Social, Notification, Knowledge, CRM, and File Storage SDKs. Agent consumes RBAC/domain SDKs, and app packages remain transport/composition roots. The existing shared advisory-lock helper imports database configuration, not business-module tables (`libs/shared/backend/database/config/src/lib/advisory-lock.ts:1-55`).

The live concurrency mechanisms divide into these current categories:

| Current mechanism                                   | Current use                                             | Current boundary                                  |
| --------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------- |
| Composite uniqueness + conflict recovery            | RBAC permission and grant identity                      | One natural-key row/relation                      |
| PostgreSQL advisory lock                            | Telegram bootstrap and free-subscription provisioning   | One namespaced key while the callback runs        |
| Transactional repair                                | Existing RBAC grant duplicates                          | Three RBAC grant tables during maintenance        |
| Content hash + unique source path                   | Knowledge skip/source identity                          | Source identity and already-indexed detection     |
| Persisted status/timestamp/action/Broadcast records | OAuth, notifications, AI execution, cron, transcription | Recorded state read and updated by separate calls |
| Process-local `Set`/`Map`                           | Order proceed and Agent editor conversations            | One running process/service instance              |
| Sequential SDK/controller orchestration             | Cart, checkout, providers, Social, File Storage, CRM    | Each individual HTTP/repository mutation          |

No operation-attempt, inbox, outbox, or lease model and no explicit `Idempotency-Key` header was found in the inspected issue-213 paths.

## Historical Context (from thoughts/)

- `thoughts/shared/research/singlepage/ISSUE-211.md` contains the original Telegram/RBAC race research and the post-implementation cross-module audit that produced issue #213. Its pre-implementation free-subscription statements are superseded; its appended cross-module findings match current live code.
- `thoughts/shared/plans/singlepage/ISSUE-211.md` and `thoughts/shared/handoffs/singlepage/ISSUE-211-progress.md` record the delivered natural keys, repair operation, advisory locks, Telegram routing, diagnostics, and real concurrency tests.
- `thoughts/shared/research/singlepage/ISSUE-173.md` traces product checkout, active-subscription validation, and order proceed history.
- `thoughts/shared/research/singlepage/ISSUE-158.md` records the earlier OpenRouter billing baseline; the current code now includes request-local usage settlement, while its shared balance update remains read/modify/write.
- `thoughts/shared/research/singlepage/ISSUE-199.md` records the single canonical OpenRouter/MCP execution path, requester/reply-subject identity split, and profile-scoped durable action presentation.
- `thoughts/shared/research/singlepage/ISSUE-209.md` records Agent ownership of Telegram commands and assistant-management conversations, with `apps/telegram` retained as the transport adapter.
- `thoughts/shared/research/singlepage/ISSUE-174.md` documents notification create/relation/send ordering and CRM notification callers.

## Related Research

- `thoughts/shared/research/singlepage/ISSUE-211.md`
- `thoughts/shared/research/singlepage/ISSUE-173.md`
- `thoughts/shared/research/singlepage/ISSUE-158.md`
- `thoughts/shared/research/singlepage/ISSUE-199.md`
- `thoughts/shared/research/singlepage/ISSUE-209.md`
- `thoughts/shared/research/singlepage/ISSUE-189.md`
- `thoughts/shared/research/singlepage/ISSUE-192.md`
- `thoughts/shared/research/singlepage/ISSUE-174.md`
- `thoughts/shared/research/singlepage/ISSUE-185.md`
- `thoughts/shared/research/singlepage/ISSUE-154.md`

## Open Questions

- The research did not inspect external payment, OpenRouter, Telegram, email, embedding, or storage provider documentation, so provider-side support for stable idempotency keys is not established here.
- Social message `sourceSystemId` is scoped by controller lookups that also know chat/thread/transport context, while the database field itself is nullable and unconstrained; the codebase does not currently define one persisted composite natural key for all transports.
- The existing AI execution action describes work after an invocation starts. The repository has no separately named durable trigger-claim record for the `(trigger message, replying profile)` pair in the inspected path.
- The issue-213 browser/database observations remain the acceptance baseline; this research phase did not repeat live Telegram/provider sends or mutate the incomplete cart.

## Known Pitfalls (from implementation)

### Incident 2 — Outdated test doubles for local services and observer completion

- **Stage**: Phase 4
- **Occurrences**: 6
- **Symptom**: Telegram title tests stopped before generation. The checkout webhook test waited for a second deletion.
- **Root Cause**: The fixtures still modeled creation over HTTP and one observer deletion per request step.
- **Fix**: Provide local thread and placement methods and wait for one deletion after the last successful step. Use the real selection service in the cart fixture and supply the invoice amount and recovery callback in payment fixtures. For #418 and #448, use Social message IDs, the current stage decisions contract and its separate opening question. Assert that an assignment handback alone schedules a new event. For the API test, configure the metered reserve and defer dummy settlement until the first webhook.
- **Reusable Pattern**: Verify the stored result and the acknowledgement boundary when moving orchestration into a service.

### Incident 4 — Record access configuration in isolated assemblies

- **Stage**: Phase 4
- **Occurrences**: 2
- **Symptom**: Integration fixtures failed with a missing record access provider before testing the operation.
- **Root Cause**: Standalone test assemblies did not install the record access hooks configured by the mounted API. Some mocks also replaced shared schemas.
- **Fix**: Install the Subject record access provider in RBAC fixtures and explicit isolated hooks in lower modules. Preserve shared schemas in mocks. Configure access in the isolated API tests and grant the operator access to the private fixture by its exact ID.
- **Reusable Pattern**: Build test assemblies with their actual record access and lifecycle dependencies.

### Incident 5 — RBAC build dependency cycle

- **Stage**: Phase 4
- **Occurrences**: 2
- **Symptom**: Nx rejected the RBAC build before compilation. The shortest reported path was `@sps/rbac → @sps/middlewares → @sps/rbac`.
- **Root Cause**: Seven test files in RBAC and Agent imported global middleware or the Host renderer in `37c2efd385`. Nx counts test imports as project dependencies. Host, Agent, middleware and the modules they use could reach each other through those imports.
- **Fix**: Move HTTP composition tests to the API suites and the CRM rendering check to Host. Keep service assertions and shared fixtures in RBAC. Include the Nx workspace graph in the dependency checker. An independent topological sort ordered all 46 projects and all 36 build tasks for RBAC, Agent and middleware.
- **Reusable Pattern**: Check the entire project graph after moving tests. Keep `^tsc:build` and cycle detection enabled.

### Incident 9 — Service composition and payment checks lost established contracts

- **Stage**: Phase 4
- **Occurrences**: 2
- **Symptom**: The Agent composition type check and the check for an older CloudPayments invoice failed.
- **Root Cause**: The notify handler hid a public constructor property. Reconciliation omitted the previously stored provider reference even when available.
- **Fix**: Retain the public readonly service and match an available provider reference in both CloudPayments confirmation paths. Retain the original assertion for the known reference on a signed webhook. The Billing rerun passed all 82 tests.
- **Reusable Pattern**: Test the populated reference and the recovery path after a lost response.

### Incident 12 — Execution inputs missing in scenario assemblies

- **Stage**: Phase 4
- **Occurrences**: 2
- **Symptom**: The employee scenario saved a message but could not find pending work.
- **Root Cause**: The isolated app skipped the message and thread publishers installed by the mounted RBAC app.
- **Fix**: Configure the same access and publication hooks in createScenarioAssembly. Leave dispatch under scenario control. Use an offline token counter for rollback fixtures with a mocked provider. Exercise Social retry through the message worker and check its saved preparation count.
- **Reusable Pattern**: Check persisted publication signals before running a worker. Keep the network guard in a caller-owned transaction.
