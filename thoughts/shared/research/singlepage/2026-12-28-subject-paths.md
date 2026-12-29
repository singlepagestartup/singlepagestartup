# Доступ к 17 маршрутам Subject без общего разрешения

**Итог.** Пять чтений получают разрешение с конкретным ID владельца. Пять операций относятся к служебным процессам. Из них только заморозка проверяет ключ оператора на уровне маршрута. Ещё семь путей закрыты для обычной роли `user` при поставляемых правах. Для последних семи проверка в контроллере сама по себе не даёт доступ через HTTP. Во всех 17 случаях требуется сохранить закрытый доступ.

## Как читать результаты

Сравнение маршрутов использует собранный контроллер Subject и подключённую БД разработки. При проверке для каждой пары метод и путь сервис Permission искал совпадение. Результат и список назначенных ролей сверялись со снимками Permission и RolesToPermissions в репозитории.

Проверка подставляет случайный UUID в каждую переменную. Случайные ID не проверяют персональные выдачи конкретному пользователю. Поле `mw` считает только явно назначенные middleware. Авторизацию API оно не учитывает. Реестр охватывает маршруты Subject, начинающиеся с `/:id/` или `/:uuid/`, и раскрывает три значения `:kind`. Маршруты с другим первым сегментом в выборку не входят.

**Общий порядок.** Эти пути проходят через middleware авторизации API. Правильный ключ оператора проходит общую проверку. Для обычного токена действуют метод и маршрут, а затем проверка ролей. В снимке 719 разрешений, 5 ролей, 49 связей. Единственная HTTP-запись с `* *` (ID `7e8e189b-e067-4a23-8ad6-3ba0756b2914`) связана с ролью `admin`. Поэтому там, где в таблице написано «корневой доступ», имеется в виду действующее назначение роли с этим разрешением либо служебный ключ. Далее применяются указанные локальные проверки. При отсутствии подходящей выдачи и корневого доступа обычный пользователь получает отказ до контроллера. Дополнительные точные разрешения в конкретной установке надо проверять на её реальных ID.

Разрешение без привязок к ролям пропускает любого вызывающего до локальных проверок. Отсутствие разрешения закрывает этот путь для обычного пользователя. Поэтому автоматическое добавление 17 шаблонов без ролей изменит политику, в том числе для платёжных и административных действий.

Источники общей проверки в репозитории

- `libs/middlewares/src/lib/is-authorized/index.ts:49–107` и `routes/singlepage.ts`.
- `libs/modules/rbac/models/permission/backend/app/api/src/lib/service/singlepage/index.ts:250–309`, включая корневое разрешение `HTTP * *`.
- `libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/authentication/is-authorized/index.ts:22–36` и `service/singlepage/is-authorized/index.ts:57–82, 121–156, 217–237`. Само значение секрета в отчёт не включено.

Далее `C` и `S` означают `libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage` и соседний `service/singlepage`. `M` обозначает `libs/modules/rbac/models/subject/backend/app/middlewares/src/lib`. `P` в ссылках на исходники означает каталог `C/social-module/profile/find-by-id`. Номер маршрута указывает строку в `C/index.ts` на момент чтения.

## По каждому маршруту

Обозначение `A` ниже указывает на `S/social-module/profile/ownership/index.ts`. Код создаёт роль владельца, разрешения на конкретные адреса, связи с ролью и назначение владельцу (строки 97–124, 179–281). Гости и агенты исключены. Вызовы выдачи см. в `S/index.ts:1486,1557,1986` и `S/authentication/first-administrator/index.ts:114`. Пять персональных разрешений описывают механизм выдачи. Проверить назначение у конкретного пользователя по случайному UUID невозможно.

### 1. POST `/:id/ecommerce-module/orders/:ecommerceModuleOrderId/subscription-period/freeze`

**Оператор, штатная операция.** Маршрут миграции подписки. Даже корневой JWT без секрета не проходит отдельный операторский middleware. Обработчик запрашивает ожидаемое время изменения. Сервис сверяет принадлежность заказа и действующие продуктовые права. Сохранить только операторский вызов.

Источники — `C/index.ts:2521`, `M/request-operator-secret/index.ts`, `C/ecommerce-module/order/freeze-subscription-period/index.ts:10–25`, `S/ecommerce/order/freeze-subscription-period/index.ts:17–92`, `tools/runtime/framework-widget-links.ts:919–931,990–1003`.

### 2. GET `/:id/billing-module/balance`

**Персональная выдача.** При входе зарегистрированного Subject создаётся точный GET для его баланса. JWT должен принадлежать этому Subject. Допускается действительный служебный ключ. Сохранить выдачу по владельцу, при отказе проверить роль и точный URL.

Источники — `C/index.ts:2541`, `A:228–232`, `M/request-subject-is-owner/index.ts:33–65`, `C/billing-module/balance/index.ts:10–16`.

### 3. GET `/:id/social-module/profiles`

**Персональная выдача.** Частная роль владельца получает GET коллекции только своего Subject. Контроллер ищет связанные профили. Для подписанного владельца вызов ensure может восстановить профиль уже после допуска. При отсутствии разрешения сначала восстановить выдачу во время входа.

Источники — `C/index.ts:2547`, `A:124,179–187,233`, `C/social-module/profile/find.ts:10–23`, `M/request-subject-is-owner/index.ts:33–65`.

### 4. GET `/:id/social-module/profiles/:socialModuleProfileId/avatar`

**Персональная выдача.** Точный GET создаётся только для выбранного личного профиля. Нужны действующий JWT владельца и однозначная связь с личным профилем. Смену владельца или отсутствие связи проверяет middleware. Сохранить точную выдачу.

Источники — `C/index.ts:2561`, `A:171–186,214,235–238`, `C/index.ts:352–358`, `M/request-profile-subject-is-owner/index.ts:65–138`, `P/avatar/find.ts:7–14`.

### 5. GET `/:uuid/identities`

**Персональная выдача.** Чтение способов входа получает адрес с UUID конкретного Subject. Доступ владельца по токену либо по действительному служебному ключу. Сохранить механизм входа, проверить, что личная роль никому не передана.

Источники — `C/index.ts:2689`, `A:234`, `C/index.ts:3409`, `M/request-subject-is-owner/index.ts:33–65`, `Subject README.md:1293–1296`.

### 6. POST `/:id/check`

**Внутренняя сверка заказов.** Checkout формирует подписанный POST для конкретного Subject. Observer проверяет подпись и добавляет служебный ключ. Общая проверка допускает также корневую роль. Локального фильтра оператора нет. Проверка настройки секрета в обработчике не проверяет запрос. Для вызова только из Observer добавить отдельную проверку оператора. В снимке имеется GET того же пути, он не даёт POST.

Источники — `C/index.ts:2706`, `C/findById/check.ts:14–30`, `S/ecommerce/order/checkout/index.ts:1715–1755`, `libs/middlewares/src/lib/observer/index.ts:239–254`.

### 7. POST `/:id/telegram/sync-membership`

**Внутренний вызов Telegram.** Бот отправляет статус членства с операторским ключом. Сервис может выдать или снять роли. Сейчас общей проверки достаточно также для корневой роли. Добавить проверку оператора до разбора события и сохранить штатный вызов бота.

Источники — `C/index.ts:2731`, `apps/telegram/src/lib/telegram-bot.ts:1490–1501`, `C/telegram/sync-membership.ts:13–47`, `S/telegram/sync-membership/index.ts:91–131,182–252`.

### 8. POST `/:uuid/notify`

**Служебное уведомление.** HTTP-доступ ограничен общим корневым доступом. Обработчик принимает адресата из пути и параметры уведомления, проверяет настройку секрета. Внутренние вызовы из CRM и заказов идут через сервис. Найден серверный SDK, активный внешний потребитель HTTP в просмотренном коде не найден. Проверить интеграции, затем ограничить HTTP операторским ключом либо снять регистрацию.

Источники — `C/index.ts:2783`, `C/notify.ts:10–24`, `S/notify.ts:24–86`, `S/crm/form/notifications.ts:60`, `S/ecommerce/order/proceed/index.ts:706,1650`, `sdk/server/src/lib/singlepage/notify.ts`.

### 9. POST `/:uuid/ecommerce-module/products/:productId/enforce`

**Старая операция обработки платежей.** Корневой доступ. Обработчик проверяет существование настройки секрета, читает связи заказа и сам выполняет привилегированные записи. Он может менять состояние заказа и платёжного намерения. Актуального вызывающего кода для HTTP не нашёл. Проверить внешних операторов, затем снять путь либо добавить обязательную проверку ключа и покрыть повторную обработку заказа.

Источники — `C/index.ts:2800`, `C/ecommerce-module/product/enforce.ts:17–45,194–219,337–365`, `S/ecommerce/order/proceed/index.ts`.

### 10. POST `/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/threads/:socialModuleThreadId/skills/:socialModuleSkillId/run`

**Запуск навыка.** Общего разрешения участнику нет. Даже после корневой проверки нужны доступ к профилю, связь ветки с чатом, право записи, участие в чате и связь профиля с навыком. Создаются источник знаний и сообщения. В текущем интерфейсе вызов этого пути не найден. При подтверждении пользовательского запуска выдать отдельное ограниченное право после проверки платности и области действия. Иначе убрать устаревший вход после проверки внешних клиентов.

Источники — `C/index.ts:3103`, `C/index.ts:691–704`, `M/request-customer-work-chat/index.ts:35–57`, `M/request-social-module-thread-belongs-to-chat/index.ts:20–40`, `P/chat/find-by-id/thread/find-by-id/skill/find-by-id/run/index.ts:58–65,93–116,219–245`.

### 11. GET `/:id/social-module/profiles/:socialModuleProfileId/mcp/servers`

**SDK есть, обычный владелец не допущен.** Для аккаунта без корневой роли и отдельной выдачи запрос остановится в RBAC. Даже после этого обработчик требует JWT действующего обычного Subject с тем же ID, связь с профилем и открывает каталог только для разрешённых серверов. Одного операторского ключа недостаточно. В рабочем интерфейсе вызов не нашёл. Если каталог нужен владельцу, отдельно разрешить чтение этой аудитории и сохранить проверку профиля и сессии. Иначе убрать неиспользуемый контракт после проверки внешних клиентов.

Источники — `C/index.ts:3306`, `C/index.ts:3306–3308`, `P/mcp/server/find/index.ts:13–65 и unit.spec.ts:74`, `sdk/server/src/lib/singlepage/social-module/profile/find-by-id/mcp/server/find.ts:46`.

### 12. GET `/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources/personal`

**Персональная выдача.** Чтение личных заметок получает точный URL после выбора профиля. Нужны действующая JWT-сессия и личная связь. Ответ разделяет собственные материалы и память клиента, указывает доступность редактирования. Сохранить GET с конкретными ID. Соседние POST и PATCH имеют отдельные записи.

Источники — `C/index.ts:3312`, `A:235–241`, `C/index.ts:352–358`, `P/knowledge/source/personal/index.ts:64–86`, `S/social-module/profile/knowledge/personal.ts:73,116`.

### 13. GET `/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources`

**Прежний список знаний.** Доступ для корневого пользователя с собственной активной сессией и личным профилем. Операторский ключ отдельно не удовлетворяет personalProfileOwner. Обработчик допускает переключение целевого профиля через параметры чата и скрывает customer-memory. Публичный GET выдавать опасно. Направить интерфейс и внешние вызовы на /personal либо на адрес с чатом, затем снять устаревший путь. Исправить старое описание в libs/modules/rbac/README.md:239–247.

Источники — `C/index.ts:3333`, `P/knowledge/source/find.ts:22–54`, `P/knowledge/source/helpers/index.ts:66–117`, `C/index.ts:352–358,3333–3337`.

### 14. POST `/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources`

**Прежний маршрут для создания источника.** Нужны корневой доступ, JWT своего Subject и личная связь. Имя и содержимое проверяются, целевой профиль определяется через параметры. Рабочие клиенты создают личную заметку по /personal или документ помощника по адресу чата. Перевести оставшихся внешних клиентов и убрать общий обработчик создания.

Источники — `C/index.ts:3339`, `P/knowledge/source/create.ts:19–72`, `P/knowledge/source/helpers/index.ts:66–117`, `S/social-module/profile/knowledge/sources.ts:190–241`.

### 15. PATCH `/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId`

**Прежний маршрут для правки.** Та же проверка личной сессии и корневого доступа. Дополнительно необходима единственная связь источника с целевым профилем и допустимая область источника. Личная правка уже использует /personal, у помощника есть маршрут с чатом. Перевести текущих клиентов и убрать старое изменение.

Источники — `C/index.ts:3345`, `P/knowledge/source/find-by-id/update.ts:18–56`, `P/knowledge/source/helpers/index.ts:180–233`.

### 16. POST `/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId/reindex`

**Прежний маршрут для переиндексации.** Корневой доступ плюс личная сессия и проверка одного привязанного источника. Обработчик запускает переиндексацию. Сохранить отдельное разрешение на переиндексацию в нужной области чата. Для личной заметки не добавлять действие без подтверждённого сценария. Проверить внешние вызовы до снятия.

Источники — `C/index.ts:3351`, `P/knowledge/source/find-by-id/reindex.ts:17–40`, `P/knowledge/source/helpers/index.ts:180–233`.

### 17. DELETE `/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId`

**Прежний маршрут для удаления.** Корневой доступ, личная сессия и проверка связи с источником. Обработчик напрямую вызывает удаление. Для удаления из чата используется отдельный путь с проверкой управляемого профиля и подтверждением в сценарии агента. Не переносить это право на общий адрес. После проверки внешних вызовов удалить старую операцию.

Источники — `C/index.ts:3357`, `P/knowledge/source/find-by-id/delete/index.ts:22–42`, `P/knowledge/source/helpers/index.ts:180–233`.

## Что изменилось вне 17 маршрутов

До изменений было 270 сочетаний метода и пути, из них 252 с общим разрешением. Теперь их 274 и 257 соответственно. Повторов нет. Для каждого совпадения роли в БД разработки и в снимках одинаковы.

### Изменения разрешений

- `GET /:id/ecommerce-module/stores/:storeId/crm-module/task-count` — добавлен. Permission `845b7e64-7e93-4741-9600-a73a43b5fe5a`, связей с ролями 0.
- `GET /:id/ecommerce-module/stores/:storeId/currencies` — добавлен. Permission `49994235-ba6f-4edc-8ce6-80ec58eee34b`, связей с ролями 0.
- `GET /:id/ecommerce-module/stores/:storeId/order-count` — добавлен. Permission `0d9772e0-d957-41ca-aae3-7bd350942df0`, связей с ролями 0.
- `GET /:id/ecommerce-module/stores/:storeId/product-count` — добавлен. Permission `4a1e1a91-359c-4308-a498-e322aafcc0da`, связей с ролями 0.
- `POST /:id/ecommerce-module/stores/:storeId/products` — добавлен. Permission `cc171181-14ca-4d6e-a9ff-45fa7bc4bbaf`, связей с ролями 0.
- `POST /:id/ecommerce-module/stores/:storeId/products/:productId/offers` — добавлен. Permission `5ebe65b0-42d7-4e2d-bce2-6540e09436a9`, связей с ролями 0.
- `GET /:id/ecommerce-module/stores/:storeId/overview` — удалён. В актуальном снимке шаблона нет.
- `POST /:id/ecommerce-module/offers` — удалён. В актуальном снимке шаблона нет.

Оба прежних разрешения изменили адрес с сохранением ID. GET агрегата перешёл к счётчику товаров, POST предложений перешёл к созданию товара с первым предложением. Прежний POST обслуживал оба сценария, теперь второй путь добавляет предложение к существующему товару. У каждого из четырёх остальных новых путей собственная запись. Массив из шести Permission в `align-ids.json` и скрипт `align-grants.ts` описывают перенос. Проверки пользователя и магазина выполняются в контроллере и сервисе. Привязка предложения к товару другого магазина проверяется при записи.

Единственное изменение типа совпадения — `POST /:id/social-module/profiles/:socialModuleProfileId/chats`. Теперь Permission `480a31d6-247a-4e3c-b53d-24bed0608333` связан с ролью `user` (одна связь в обеих выборках). Для доступа по этому разрешению нужна действующая связь Subject с ролью user. Контроллер требует активную сессию и личный профиль.

### Изменения числа локальных проверок

В 24 из 268 сохранившихся сочетаний метода и пути изменилось число явных middleware. Справочники развёрнуты по трём вариантам `:kind`. Ранее `DefaultApp` подключал обработчик проверки ко всем методам пути. Сейчас он регистрирует его для конкретного метода. Для операций записи, которые зависели от неявной проверки, ограничения назначены явно.

- `DELETE /:id/ecommerce-module/stores/:storeId/crm-module/funnels/:funnelId/stages/:stageId` (0 → 3)
- `GET /:id/ecommerce-module/stores/:storeId/directories/attribute-keys` (1 → 2)
- `GET /:id/ecommerce-module/stores/:storeId/directories/attribute-keys/:recordId` (1 → 2)
- `GET /:id/ecommerce-module/stores/:storeId/directories/attributes` (1 → 2)
- `GET /:id/ecommerce-module/stores/:storeId/directories/attributes/:recordId` (1 → 2)
- `GET /:id/ecommerce-module/stores/:storeId/directories/categories` (1 → 2)
- `GET /:id/ecommerce-module/stores/:storeId/directories/categories/:recordId` (1 → 2)
- `GET /:id/ecommerce-module/stores/:storeId/products` (1 → 2)
- `GET /:id/ecommerce-module/stores/:storeId/products/:productId` (1 → 2)
- `HEAD /:id/ecommerce-module/stores/:storeId/crm-module/tasks/:taskId/social-module/chats/:chatId/threads/:threadId/artifacts/:artifactId` (0 → 3)
- `HEAD /:id/ecommerce-module/stores/:storeId/crm-module/tasks/:taskId/social-module/chats/:chatId/threads/:threadId/messages/:messageId/attachments/:attachmentId` (0 → 3)
- `PATCH /:id/ecommerce-module/stores/:storeId/directories/attribute-keys/:recordId` (1 → 2)
- `PATCH /:id/ecommerce-module/stores/:storeId/directories/attributes/:recordId` (1 → 2)
- `PATCH /:id/ecommerce-module/stores/:storeId/directories/categories/:recordId` (1 → 2)
- `PATCH /:id/ecommerce-module/stores/:storeId/products/:productId` (1 → 2)
- `PATCH /:id/stores/:storeId/customer-work/tasks/:taskId/notes/:sourceId` (0 → 2)
- `POST /:id/billing-module/wallets` (0 → 1)
- `POST /:id/ecommerce-module/stores/:storeId/billing-module/wallet-assignments` (0 → 2)
- `POST /:id/ecommerce-module/stores/:storeId/crm-module/funnels` (0 → 2)
- `POST /:id/ecommerce-module/stores/:storeId/directories/attribute-keys` (1 → 2)
- `POST /:id/ecommerce-module/stores/:storeId/directories/attributes` (1 → 2)
- `POST /:id/ecommerce-module/stores/:storeId/directories/categories` (1 → 2)
- `POST /:id/ecommerce-module/stores/:storeId/employees` (1 → 2)
- `POST /:id/ecommerce-module/stores/:storeId/products/:productId/images` (1 → 2)

### Решения по доступу

Первым делом сохранить отказ для пользовательских токенов на операциях расчётов, смены ролей и уведомлений. Там, где внешний вызов должен принадлежать только служебному процессу, явно проверить служебное удостоверение и сохранить отдельное разрешение на метод и путь. Не выдавать глобальный шаблон вместо персональных прав. Для старых SDK проверить потребителей в Startup и развёрнутых клиентах. В репозитории личные заметки явно выбирают `personal: true`, а интерфейс помощника и Агент используют путь с чатом. См. `libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/social-module/profile/chat/message/list/default/hooks/use-profile-sidebar.ts:147–170,228–248`, серверный SDK `social-module/profile/find-by-id/knowledge/source/{find,create,find-by-id/update}.ts` и `libs/modules/rbac/models/subject/README.md:1188–1218`.

Поиск по текущему исходному коду не подтверждает обращения внешних инсталляций. Проверять персональные записи следует на UUID владельца и контрольного чужого Subject с учётом назначения роли, действующей сессии и состояния связей. При смене состава ролей в Startup повторить проверку корневого разрешения. Выводы относятся к коду и предоставленным снимкам. Репозиторий и база данных для этой проверки не изменялись.
