---
date: 2026-12-30T10:45:17Z
researcher: flakecode
git_commit: 53e1c34b588c1878773c4f08864f775b77c86284
branch: issue-613-catalogue-subject-actions
repository: singlepagestartup
topic: "RBAC. Изменения каталога по ресурсам, HTTP-методам и разрешениям Subject"
tags: [research, codebase, rbac, ecommerce, catalogue]
status: complete
last_updated: 2026-12-30
last_updated_by: flakecode
---

# Права продавца на изменения каталога в #613

**Дата** 30 декабря 2026 года · **Автор** flakecode · **Репозиторий** singlepagestartup
**Ветка** `issue-613-catalogue-subject-actions` · **Ревизия** `53e1c34b588c1878773c4f08864f775b77c86284`

## Research Question

Какие операции из [#613](https://github.com/singlepagestartup/singlepagestartup/issues/613) доступны продавцу после #609, где проверяются права и какие отличия от старого API видит клиент?

## Summary

В ревизии `a14326272c` из задачи все изменения шли через один POST. Клиент указывал сущность и метод в теле запроса. Для RBAC создание магазина и удаление предложения требовали одного разрешения. В текущем `main` у 28 операций продавца отдельные маршруты, обработчики и методы обоих SDK. Прежнего обработчика и экспорта нет, Permission общего POST архивирован. Вторая группа из 21 разрешения охватывает чтение, формы товара, справочники и установку значения атрибута.

По всем 49 шаблонам в поставке и подключённой базе совпадают ID, HTTP-методы и пути. Связей с ролями в обоих источниках нет. После общей проверки каждый маршрут требует входа под указанным Subject. Для изменений существующих записей действуют дополнительные проверки принадлежности. Настройки отдельных установок могут сузить доступ.

Условия задачи и текущая схема расходятся в одном существенном месте. PostgreSQL запрещает сохранять один товар в двух магазинах. Отдельно воспроизвёл ошибку в PATCH атрибута. Сервер отклоняет дату после сериализации в JSON.

## Detailed Findings

### Карта операций

Префикс путей — `/api/rbac/subjects/:id/ecommerce-module`. Строка указывает на `libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/index.ts`. ID в столбце Permission соответствует файлу `libs/modules/rbac/models/permission/backend/repository/database/src/lib/data/<id>.json`. Связи с ролями проверены в `libs/modules/rbac/relations/roles-to-permissions/backend/repository/database/src/lib/data` и в PostgreSQL, включая архивные записи.

В каждой строке первым стоит `signedInSubject`. В таблице приведены остальные middleware без префикса `catalog` из строк 572–668 контроллера. Прочерк означает, что отдельных проверок ресурса в маршруте нет. Запись «SDK» означает, что при поиске по имени метода прямой вызов в интерфейсе или MCP не найден.

| Сущность                                   | Метод и путь                                                          | Permission                             | Проверки после входа                                 | Метод SDK                                                                | Потребитель          | Строка |
| ------------------------------------------ | --------------------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------ | -------------------- | ------ |
| `stores`                                   | `POST /stores`                                                        | `d0b45539-f5a6-4616-bae0-3b97450e39dc` | —                                                    | `ecommerceModuleStoreCreate`                                             | Форма магазина, #414 | 2070   |
| `stores`                                   | `PATCH /stores/:storeId`                                              | `6c6719d8-abc4-495f-94ae-563b87b70c47` | StoreOwner                                           | `ecommerceModuleStoreFindByIdUpdate`                                     | Настройки            | 2079   |
| `stores`                                   | `DELETE /stores/:storeId`                                             | `e4166b1a-eda3-4176-8c1a-e30772a9d0fc` | StoreOwner                                           | `ecommerceModuleStoreFindByIdDelete`                                     | SDK                  | 2088   |
| `products`                                 | `PATCH /products/:productId`                                          | `093e6cd8-a729-4d39-ac67-0435e04d22bb` | ProductOwner                                         | `ecommerceModuleCatalogProductUpdate`                                    | Редактор             | 2097   |
| `products`                                 | `DELETE /products/:productId`                                         | `de8c4e9f-76a7-465f-85da-e2d790f26aa4` | ProductOwner                                         | `ecommerceModuleCatalogProductDelete`                                    | SDK                  | 2106   |
| `stores-to-products`                       | `POST /stores/:storeId/offers`                                        | `b2c46e27-9805-4665-aca5-50bbd45821d6` | StoreOwner                                           | `ecommerceModuleStoreFindByIdOfferCreate`                                | SDK                  | 2115   |
| `stores-to-products`                       | `PATCH /stores/:storeId/offers/:offerId`                              | `24ca2989-dd91-4b2b-90b4-e37140c6f914` | StoreOwner → StoreOffer                              | `ecommerceModuleStoreFindByIdOfferFindByIdUpdate`                        | Редактор, #414       | 2124   |
| `stores-to-products`                       | `DELETE /stores/:storeId/offers/:offerId`                             | `ca0abf0b-6adb-4f77-8d53-ca52060898ff` | StoreOwner → StoreOffer                              | `ecommerceModuleStoreFindByIdOfferFindByIdDelete`                        | SDK                  | 2133   |
| `stores-to-products-to-stores-to-products` | `POST /stores/:storeId/offers/:offerId/links`                         | `e579686c-93cb-43f2-97f7-bc0bbe9a2a5f` | StoreOwner → StoreOffer                              | `ecommerceModuleStoreFindByIdOfferFindByIdLinkCreate`                    | Редактор, #414       | 2142   |
| `stores-to-products-to-stores-to-products` | `PATCH /stores/:storeId/offers/:offerId/links/:linkId`                | `77b137ab-adbb-4a36-8518-0545e7342af8` | StoreOwner → StoreOffer → OfferLinkScope             | `ecommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdUpdate`            | SDK                  | 2151   |
| `stores-to-products-to-stores-to-products` | `DELETE /stores/:storeId/offers/:offerId/links/:linkId`               | `13a85b9a-0d07-4d4f-8aac-11d74b38ffcc` | StoreOwner → StoreOffer → OfferLinkScope             | `ecommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdDelete`            | Редактор             | 2166   |
| `attributes`                               | `PATCH /stores/:storeId/attributes/:attributeId`                      | `aad4e36a-2c85-4acc-8b11-b9344128813f` | StoreOwner → StoreAttribute                          | `ecommerceModuleStoreFindByIdAttributeFindByIdUpdate`                    | #414                 | 2181   |
| `attributes`                               | `DELETE /stores/:storeId/attributes/:attributeId`                     | `91750026-b50b-4189-9e6c-493028886ce4` | StoreOwner → StoreAttribute                          | `ecommerceModuleStoreFindByIdAttributeFindByIdDelete`                    | Редактор             | 2194   |
| `stores-to-attributes`                     | `POST /stores/:storeId/attribute-links`                               | `a00eb3a2-71af-4f5a-87ae-068af9117c0e` | StoreOwner                                           | `ecommerceModuleStoreFindByIdAttributeLinkCreate`                        | SDK                  | 2207   |
| `stores-to-attributes`                     | `PATCH /stores/:storeId/attribute-links/:linkId`                      | `d4bfc54e-914c-4239-bde3-0b6371700808` | StoreOwner → StoreAttributeScope                     | `ecommerceModuleStoreFindByIdAttributeLinkFindByIdUpdate`                | SDK                  | 2216   |
| `stores-to-attributes`                     | `DELETE /stores/:storeId/attribute-links/:linkId`                     | `fc1f6292-d777-40ea-924e-4d3de8f95b52` | StoreOwner → StoreAttributeScope                     | `ecommerceModuleStoreFindByIdAttributeLinkFindByIdDelete`                | SDK                  | 2230   |
| `products-to-attributes`                   | `POST /stores/:storeId/products/:productId/attribute-links`           | `1319c24c-00ab-4719-8226-00b7c245e477` | StoreOwner → StoreProduct                            | `ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkCreate`         | SDK                  | 2244   |
| `products-to-attributes`                   | `PATCH /stores/:storeId/products/:productId/attribute-links/:linkId`  | `a0681873-6ce5-43bd-961a-151a6aefc219` | StoreOwner → StoreProduct → ProductAttributeScope    | `ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdUpdate` | SDK                  | 2254   |
| `products-to-attributes`                   | `DELETE /stores/:storeId/products/:productId/attribute-links/:linkId` | `d0762d5e-4e63-445a-9cb4-f554c30ca53b` | StoreOwner → StoreProduct → ProductAttributeScope    | `ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdDelete` | SDK                  | 2269   |
| `stores-to-products-to-attributes`         | `POST /stores/:storeId/offers/:offerId/attribute-links`               | `c1abfc4c-5799-4ce5-8c4e-6b484451a464` | StoreOwner → StoreOffer                              | `ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkCreate`           | SDK                  | 2284   |
| `stores-to-products-to-attributes`         | `PATCH /stores/:storeId/offers/:offerId/attribute-links/:linkId`      | `bb521399-ba47-4973-9a82-4fdc0baff087` | StoreOwner → StoreOffer → OfferAttributeScope        | `ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdUpdate`   | SDK                  | 2294   |
| `stores-to-products-to-attributes`         | `DELETE /stores/:storeId/offers/:offerId/attribute-links/:linkId`     | `b399ad64-8957-4ea1-97c7-ef958755c1f3` | StoreOwner → StoreOffer → OfferAttributeScope        | `ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdDelete`   | SDK                  | 2309   |
| `attribute-keys-to-attributes`             | `POST /stores/:storeId/attributes/:attributeId/keys`                  | `06738cdc-491d-4042-9fda-5cb4510cdf47` | StoreOwner → StoreAttribute                          | `ecommerceModuleStoreFindByIdAttributeFindByIdKeyCreate`                 | SDK                  | 2324   |
| `attribute-keys-to-attributes`             | `PATCH /stores/:storeId/attributes/:attributeId/keys/:linkId`         | `d4a87091-c224-485d-9488-fb0f0ecd78d2` | StoreOwner → StoreAttribute → AttributeKeyLinkScope  | `ecommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdUpdate`         | SDK                  | 2337   |
| `attribute-keys-to-attributes`             | `DELETE /stores/:storeId/attributes/:attributeId/keys/:linkId`        | `36f5a40b-7915-4a53-8c9f-ad0d311f96d0` | StoreOwner → StoreAttribute → AttributeKeyLinkScope  | `ecommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdDelete`         | SDK                  | 2352   |
| `attributes-to-billing-module-currencies`  | `POST /stores/:storeId/attributes/:attributeId/currencies`            | `c052b6d0-d43b-4c2d-96ca-d98e4c9c6b82` | StoreOwner → StoreAttribute                          | `ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyCreate`            | SDK                  | 2367   |
| `attributes-to-billing-module-currencies`  | `PATCH /stores/:storeId/attributes/:attributeId/currencies/:linkId`   | `ab125493-a842-4cd7-aec5-6b2eb9e1ce7d` | StoreOwner → StoreAttribute → AttributeCurrencyScope | `ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdUpdate`    | SDK                  | 2381   |
| `attributes-to-billing-module-currencies`  | `DELETE /stores/:storeId/attributes/:attributeId/currencies/:linkId`  | `9163d4eb-40cc-4c5c-bc08-0afde919fcac` | StoreOwner → StoreAttribute → AttributeCurrencyScope | `ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdDelete`    | SDK                  | 2396   |

### Действия за пределами старого диспетчера

| Ресурс                 | Метод и путь                                                  | Permission                             | Проверки после входа      | Метод SDK                                                | Потребитель                  | Строка |
| ---------------------- | ------------------------------------------------------------- | -------------------------------------- | ------------------------- | -------------------------------------------------------- | ---------------------------- | ------ |
| `products`             | `GET /stores/:storeId/products`                               | `c6e75416-e4e6-4dac-a1e8-d400e2131668` | Reader                    | `ecommerceModuleStoreFindByIdProductFind`                | Кабинет                      | 1509   |
| `products`             | `GET /stores/:storeId/products/:productId`                    | `1428a792-0a24-4e05-a2e2-55e66b7af782` | Reader                    | `ecommerceModuleStoreFindByIdProductFindById`            | Кабинет                      | 1518   |
| `products`             | `POST /stores/:storeId/products`                              | `cc171181-14ca-4d6e-a9ff-45fa7bc4bbaf` | StoreOwner                | `ecommerceModuleStoreFindByIdProductCreate`              | Кабинет, редактор, MCP, #414 | 1527   |
| `products`             | `PATCH /stores/:storeId/products/:productId`                  | `dea4c825-8313-4d51-b475-aa7d2dd0af63` | StoreOwner                | `ecommerceModuleStoreFindByIdProductFindByIdUpdate`      | Кабинет                      | 1536   |
| `images`               | `POST /stores/:storeId/products/:productId/images`            | `0b74ae66-adff-4815-a47a-501b095a422e` | StoreOwner                | `ecommerceModuleStoreFindByIdProductFindByIdImageCreate` | Кабинет                      | 1545   |
| `offers`               | `POST /stores/:storeId/products/:productId/offers`            | `5ebe65b0-42d7-4e2d-bce2-6540e09436a9` | StoreOwner → OfferProduct | `ecommerceModuleStoreFindByIdProductFindByIdOfferCreate` | Редактор, MCP, #414          | 1554   |
| `currencies`           | `GET /stores/:storeId/currencies`                             | `49994235-ba6f-4edc-8ce6-80ec58eee34b` | StoreOwner                | `ecommerceModuleStoreFindByIdCurrencyFind`               | Форма товара                 | 1563   |
| `categories`           | `GET /stores/:storeId/directories/categories`                 | `a3cf99c2-5b55-4c80-9605-1457aa837474` | Reader                    | `ecommerceModuleStoreFindByIdDirectoryFind`              | Справочник                   | 1572   |
| `attribute-keys`       | `GET /stores/:storeId/directories/attribute-keys`             | `3a95aa81-77da-4342-80ff-e074d86d44c2` | Reader                    | `ecommerceModuleStoreFindByIdDirectoryFind`              | Справочник                   | 1572   |
| `attributes`           | `GET /stores/:storeId/directories/attributes`                 | `1cd3cf49-5fb1-428f-84d4-d030f21924c6` | Reader                    | `ecommerceModuleStoreFindByIdDirectoryFind`              | Справочник                   | 1572   |
| `categories`           | `GET /stores/:storeId/directories/categories/:recordId`       | `9e184b26-5a47-45ff-b9d9-b6d9d07d0e38` | Reader                    | `ecommerceModuleStoreFindByIdDirectoryFindById`          | Справочник                   | 1581   |
| `attribute-keys`       | `GET /stores/:storeId/directories/attribute-keys/:recordId`   | `e1c2bb63-b423-4eeb-9e8b-df1fe54384f1` | Reader                    | `ecommerceModuleStoreFindByIdDirectoryFindById`          | Справочник                   | 1581   |
| `attributes`           | `GET /stores/:storeId/directories/attributes/:recordId`       | `70f72074-2012-45f2-af27-6aea1f76cc65` | Reader                    | `ecommerceModuleStoreFindByIdDirectoryFindById`          | Справочник                   | 1581   |
| `categories`           | `POST /stores/:storeId/directories/categories`                | `f750c5ea-3816-493d-87d8-b1107b9c2f96` | StoreOwner                | `ecommerceModuleStoreFindByIdDirectoryCreate`            | Справочник                   | 1590   |
| `attribute-keys`       | `POST /stores/:storeId/directories/attribute-keys`            | `80007413-2bf5-4a63-9978-d0f355b64c3f` | StoreOwner                | `ecommerceModuleStoreFindByIdDirectoryCreate`            | Справочник                   | 1590   |
| `attributes`           | `POST /stores/:storeId/directories/attributes`                | `663f740b-bb9e-4bb4-aebb-65d2f8de5d25` | StoreOwner                | `ecommerceModuleStoreFindByIdDirectoryCreate`            | Справочник                   | 1590   |
| `categories`           | `PATCH /stores/:storeId/directories/categories/:recordId`     | `7a5e93dc-6b4c-44ad-b42d-98d3f095d6c0` | StoreOwner                | `ecommerceModuleStoreFindByIdDirectoryFindByIdUpdate`    | Справочник                   | 1599   |
| `attribute-keys`       | `PATCH /stores/:storeId/directories/attribute-keys/:recordId` | `64cf2e5a-4f2f-4968-aa37-b48200f6897d` | StoreOwner                | `ecommerceModuleStoreFindByIdDirectoryFindByIdUpdate`    | Справочник                   | 1599   |
| `attributes`           | `PATCH /stores/:storeId/directories/attributes/:recordId`     | `39456c33-c809-465b-abc1-1f5c3a89bdbe` | StoreOwner                | `ecommerceModuleStoreFindByIdDirectoryFindByIdUpdate`    | Справочник                   | 1599   |
| `catalogue-context`    | `GET /catalogue-context`                                      | `6f5e34b3-fbb0-48d3-9d63-31e15155a833` | —                         | `ecommerceModuleCatalogContext`                          | Редактор, кабинет            | 2411   |
| `catalogue-attributes` | `POST /catalogue-attributes`                                  | `6063a749-15de-4ba3-9573-70973d2ab456` | —                         | `ecommerceModuleCatalogAttributeSet`                     | Редактор, MCP, #414          | 2420   |

В старой схеме было 14 сущностей и три метода. Помимо 28 операций первой таблицы оставались следующие сочетания (`sdk/model/src/lib/ecommerce-catalog.ts:450–573` и `service/singlepage/ecommerce/catalog/index.ts:689–1074,1638–1709` в ревизии из задачи).

- Для `products` отдельный POST отклоняла сама схема. Продавец создаёт товар вместе с первым предложением через `POST /stores/:storeId/products`.
- Для `attributes` самостоятельное создание записи было административным. Продавец задаёт значение у магазина, товара или предложения через `POST /catalogue-attributes`. Владелец объекта определяется по сохранённым связям. Эта операция принимает `owner.type` и `owner.id` в теле. Она не принимает `entity` или HTTP-метод.
- Для `attribute-keys`, `subjects-to-ecommerce-module-stores`, `subjects-to-ecommerce-module-products` и `subjects-to-ecommerce-module-orders` прямые POST, PATCH и DELETE относятся к административному CRUD. Установка содержит глобальный `HTTP * *` для `admin`. На создание и удаление связи с заказом есть отдельные разрешения `admin`. Разрешение на изменение предложения не даёт права назначить владельца магазина.
- Справочник ограничивает допустимые записи и проверяет версию изменения. Для правки общей категории или ключа сервис дополнительно проверяет PATCH соответствующей записи Ecommerce с токеном вызывающего. Для локального атрибута проверяет связи с магазином, товарами и предложениями (`service/singlepage/ecommerce/catalog/directories.ts:89–172,205–258`).

### Где принимается решение о доступе

Далее пути к коду Subject указаны относительно `libs/modules/rbac/models/subject`. Сокращение `API` означает `backend/app/api/src/lib`, `CAT` — `API/service/singlepage/ecommerce/catalog`.

1. Метод и путь проверяются в `API/service/singlepage/is-authorized/index.ts:133–158,215–240`. Связи с ролями разрешаются через `API/bootstrap.ts:68–90` и `libs/modules/rbac/relations/roles-to-permissions/backend/app/api/src/lib/service/singlepage/index.ts:68–89`. Если существовали только архивные назначения, маршрут не становится общедоступным. Положительное решение без ролей само по себе не даёт права записи.
2. `backend/app/middlewares/src/lib/request-signed-in-subject/index.ts:11–41` сверяет сессию с `:id` и задаёт `private, no-store`. `request-catalog-resource/index.ts:6–33` передаёт UUID из пути в конкретную проверку. Для предложения проверяются магазин и его связь с предложением. Для изменения связи дополнительно проверяется её родитель. Сбой на этом шаге отличается от отказа на общей проверке метода.
3. `API/controller/singlepage/ecommerce-module/catalog/input.ts:15–49` отклоняет тело DELETE и повторение идентификаторов пути. У PATCH предложения строгая схема без полей `storeId`, `productId` и `deletedAt`. Операции `CAT/offer/update.ts:15–36` и `CAT/offer/delete.ts:9–26` задают метод и сущность на сервере. Обработчик и сервис каждой операции загружаются через Startup. Привязка сервисов находится в `API/service/singlepage/index.ts:779–892`.
4. `CAT/index.ts:824–941,1134–1194` выполняет переданную операцию под блокировкой каталога. Здесь повторно проверяются связи и версия магазина. Вызов `createPublic` создаёт запись и право чтения. Создание магазина добавляет связь `owner` для подписанного Subject в той же транзакции (`API/repository/index.ts:114–116,151–169`). Внутренний `mutate` принимает функцию записи. Отправить через него произвольную пару сущности и метода из HTTP нельзя.
5. `CAT/index.ts:529–684` проверяет текущих владельцев. У самостоятельного товара без предложений действует прямая связь с Subject. После первого предложения учитываются все SKU, в том числе архивные. Связь бывшего создателя с товаром больше не даёт доступа к карточке магазина. Предложения для другого магазина получают 409. Товар публикации не принимает дополнительные предложения, а продавец не может менять депозит.
6. `CAT/index.ts:1317–1454,1540–1610` проверяет резервы, привязки заказов и платежей, единственность остатка и условия формул. Для использованного предложения доступно скрытие. По [правилам Permission](../../../../libs/modules/rbac/models/permission/README.md#transferring-permissions) перенос в корзину скрывает запись и сохраняет права для восстановления. При окончательном удалении триггер PostgreSQL удаляет точные разрешения. Публичное чтение остаётся на SDK самих сущностей и не служит доказательством права редактирования.

### Транспорт и типы

В `sdk/server/src/lib/singlepage/ecommerce-module/catalog/index.ts:46–82,93–556` методы задают путь, кодируют ID и передают JSON. У 28 операций есть отдельные имена типов результата, все они ссылаются на `ICatalogRecord`, в котором типизирован только `id`. Клиент в `sdk/client/src/lib/singlepage/ecommerce-module/catalog/index.ts:48–204` передаёт заголовки сессии и публичный адрес API. После успешной записи он меняет списки и карточку в React Query, запрашивает заново данные магазина и каталог и публикует событие в `globalActionsStore`. Для `attributeSet` есть отдельный обработчик обновления кеша атрибутов.

В прежнем методе `a14326272c:CAT/index.ts:1642–1648` строки `date` и `datetime` преобразовывались в даты. Сейчас SDK сериализует `Date` в строку, а `CAT/attribute/update.ts:5–18` вызывает схему `sdk/model/src/lib/ecommerce-catalog.ts:568–570`, которая ожидает `Date`. При локальном вызове `attributeUpdate` через Hono и действующие Startup Handler и Service оба корректных значения ISO получили 422. Изменение `adminTitle` и явное `date: null` дали 200, некорректная строка — 422. В этом опыте подменены транспорт, подписанный Subject и конечная запись. Он проверяет сериализацию и валидацию, не полномочия.

## Code References

Виджеты находятся в `libs/modules/rbac/models/widget/frontend/component/src/lib/singlepage/subject/me/ecommerce-module`.

- Форма магазина и настройки используют `store/create/ClientComponent.tsx:20–31` и `store/settings/StoreSettingsForm.tsx:93,165–169`. Настройки передают `expectedUpdatedAt`.
- Редактор использует `offer/create/Editor.tsx:67–76,143–197,245–324`, `offer/create/ScopedAttributeForm.tsx:91`, `offer/create/Catalog.tsx:8` и `offer/create/ClientComponent.tsx:24–26,158–176`.
- В кабинете запросы идут через `store/products/edit/ClientComponent.tsx:236,326,519,975`, `store/products/edit/ProductRelations/index.tsx:66–68`, `store/products/directories/ClientComponent.tsx:126–170` и `store/products/directories/DirectoryCreate.tsx:42`. Форма создания получает валюты и создаёт товар через `libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/me/ecommerce-module/store/product-create/client.tsx:11–27`.
- В `apps/mcp/content-management/singlepage/ecommerce` инструменты `ecommerce-offer-create` и `ecommerce-catalogue-attribute-set` передают заголовки вызывающего. `apps/mcp/lib/content-management/ecommerce-catalog.ts:8–71` по умолчанию показывает результат без записи. При записи первый инструмент выбирает создание товара или предложения, второй вызывает `ecommerceModuleCatalogAttributeSet`.
- В `apps/api/specs/scenario/singlepagestartup/issue-414/backend-seller-offers/scenario.spec.ts:115,133,250–255,903,1585` клиенты используют отдельные методы. Подготовка на строках 285–317 создаёт недостающие Permission, включая устаревший `POST /offers`. Поэтому успешный запуск этой проверки сам по себе не доказывает полноту поставки.

## Architecture Documentation

- [Связи магазина и товара](../../../../libs/modules/ecommerce/relations/stores-to-products/README.md#product-management) определяют ограничение `sps_ee_one_store_per_product`. Оно установлено в подключённой базе. Запрос из раздела об обновлении не нашёл товаров, связанных с несколькими магазинами, включая архив.
- [Каталог продавца](../../../../libs/modules/rbac/models/subject/README.md#seller-catalogue) и [описание операций](../../../../libs/modules/rbac/models/subject/sdk/model/src/lib/paths.yaml) различают создание SKU и создание товара с ценой. [Правило маршрутизации](../../../../.agents/contracts/engineering/backend-code-style.md#one-action-one-route-one-permission) описывает независимые разрешения и переопределения.

## Historical Context (from thoughts/)

[Исходная задача](../../tickets/singlepage/ISSUE-613.md) ссылается на [общий POST](https://github.com/singlepagestartup/singlepagestartup/blob/a14326272c6e91e53a1946c829067ce8fa567db3/libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/index.ts#L467-L474). В [#609](https://github.com/singlepagestartup/singlepagestartup/pull/614) появились отдельные операции (`3a3fe35db1`, `34fdafd81f`) и ограничение одного магазина (`7e871b1c97`). Старое разрешение `1b58fa17-a633-457a-997f-c791bc3245e5` имеет `deletedAt` в снимке и в базе.

## Related Research

В [#612](https://github.com/singlepagestartup/singlepagestartup/pull/626) проверена другая группа разрешений. В исходной ревизии в `apps/api/specs/scenario/singlepagestartup/issue-612/permissions/transfer.ts:74–184` штатные dump и повторный seed выполняются на временных таблицах с отдельными назначениями ролей и восстановлением из копии. Этот сценарий охватывает CRM.

## Проверки исходной ревизии

- `npm run test:scenario:issue -- singlepagestartup 609` — 10 из 10. В `issue-609/store-wallets/scenario.spec.ts:811–1037` проверены два SKU, два способа привязки к другому магазину с ответом 409, отзыв прав и доступ преемника. Сценарий использует маршруты Hono и PostgreSQL с откатом.
- `npm run test:browser:store-currency` — один сценарий Chromium прошёл. В двух сессиях проверены замена рублёвой цены на евро, повторное добавление и удаление рублёвой цены и пересчёт для двух единиц.
- `admin.grants` в Chromium прошёл. При смене Subject в связи с магазином проверены ID в PATCH, запись через API и значение после повторного открытия формы.
- Штатный `admin.product-lifecycle` дважды остановился на `tools/testing/administration/products.mjs:133–134`. После успешного POST и чтения гостем форма запрашивает подтверждение «Закрыть форму без сохранения?». Оно закрывает доступ к фильтру. Проверка скрытия редактора в `tools/testing/administration/relations-steps.mjs:108–111` проходит при открытом подтверждении. В диагностическом запуске после выбора «Закрыть без сохранения» удалось отфильтровать товар по ID, отредактировать, удалить, восстановить и окончательно удалить его. Код штатного теста на диске не менялся.
- Сравнение установленных прав с JSON не проверяет повторный импорт и откат. Сценарий #609 разделяет права на этапы воронки. Он не проверяет разрешённый PATCH и запрещённый DELETE одного предложения. Проверка 404 для старого POST в `apps/api/specs/singlepage/catalog-access.spec.ts:139–161` использует подмену общей авторизации.

### Изменения после исходной ревизии

После реализации 28 маршрутов из первой таблицы сохраняют методы, пути и ID разрешений. Вместо последней операции записи `POST /catalogue-attributes` из второй таблицы действуют три POST. Все три требуют `signedInSubject`. Шаблоны в поставке не связаны с ролями. Установка значения по ключу может создать его или обновить существующее. При переносе ограничений на изменение цены следует проверить и установку значения, и PATCH атрибута по ID.

| Владелец    | Путь POST                                     | Permission                             | Проверки после входа    | Метод SDK                                               | Потребитель                             |
| ----------- | --------------------------------------------- | -------------------------------------- | ----------------------- | ------------------------------------------------------- | --------------------------------------- |
| Магазин     | `/stores/:storeId/attributes`                 | `157461be-ba67-4c47-adaf-b883c33e4010` | StoreOwner              | `ecommerceModuleStoreFindByIdAttributeSet`              | Форма тарифа, MCP                       |
| Товар       | `/products/:productId/attributes`             | `6a9c34e4-bb85-4c23-9b93-1b5f170e7384` | ProductOwner            | `ecommerceModuleProductFindByIdAttributeSet`            | MCP, #414, #609                         |
| Предложение | `/stores/:storeId/offers/:offerId/attributes` | `5a8e7e36-983a-4557-b2d7-490006d270e8` | StoreOwner → StoreOffer | `ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet` | Редактор, форма тарифа, MCP, #414, #609 |

[Проверка 31 разрешения](../../../../apps/api/specs/scenario/singlepagestartup/issue-613/permissions/scenario.spec.ts) сопоставляет обе реализации SDK с маршрутами и правами в базе.

## Open Questions

В #613 нужно проверить общий товар двух магазинов. Действующая схема запрещает его даже для общего владельца. При проверке [действующее правило ревью](../../../../.agents/workflows/engineering/review_pr.md#management-by-relationship-reading-by-audience) требует отказа второму магазину. После уточнения цели #613 в [плане](../../plans/singlepage/ISSUE-613.md) закрепили действующее поведение. У второго магазина создание SKU того же товара возвращает 409.
