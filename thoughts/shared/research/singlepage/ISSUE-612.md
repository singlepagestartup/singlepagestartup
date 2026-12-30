---
date: 2026-12-30T11:09:00+03:00
researcher: flakecode
git_commit: 2e218c09e0915fdf319e0ffc1eb5656e1674c39e
branch: issue-612-crm-subject-actions
repository: singlepagestartup
topic: "RBAC. Действия CRM и разрешения Subject"
tags: [research, codebase, rbac, crm, permissions]
status: complete
last_updated: 2026-12-30
last_updated_by: flakecode
---

# Research: права на действия CRM в #612

**Date** 2026-12-30 · **Researcher** flakecode · **Git Commit** `2e218c09e0915fdf319e0ffc1eb5656e1674c39e` · **Branch** `issue-612-crm-subject-actions` · **Repository** singlepagestartup

## Research Question

Какие действия из [исходного контракта](https://github.com/singlepagestartup/singlepagestartup/blob/a14326272c6e91e53a1946c829067ce8fa567db3/libs/modules/rbac/models/subject/sdk/model/src/lib/crm-workspace.ts#L226-L279) можно разрешать отдельно и какие проверки выполняются при записи?

## Summary

В [прежнем сервисе](https://github.com/singlepagestartup/singlepagestartup/blob/a14326272c6e91e53a1946c829067ce8fa567db3/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/crm/workspace/index.ts#L1731-L2074) было 15 веток `kind`. В #609 вопрос и добавление в корзину получили разные маршруты, как и создание и изменение этапа. Всем 17 операциям соответствует по одному активному HTTP Permission в снимках и в базе разработки. У них нет связей с ролями по умолчанию. Сессия, полномочия в магазине и принадлежность ресурса проверяются отдельно.

## Detailed Findings

Общий префикс путей — `/api/rbac/subjects/:id/ecommerce-module/stores/:storeId/`, методов обоих SDK — `ecommerceModuleStoreFindById`. В таблице приведены ID из снимков Singlepage. Во всех строках после глобальной проверки Permission первым выполняется `signedInSubject`. Связь `storeOwner` требует владельца. Для `storeManager` подходят также `crm-manager` и `crm-manager-finance`, для `storeStaff` дополнительно подходит `crm-worker`.

| Прежнее действие                | Метод и путь                                                  | Permission                             | Middleware после проверки сессии    | Окончание метода SDK                                  | Интерфейс и строка              |
| ------------------------------- | ------------------------------------------------------------- | -------------------------------------- | ----------------------------------- | ----------------------------------------------------- | ------------------------------- |
| `create-employee`               | `POST employees`                                              | `f0508949-3666-49e7-b2f7-3bd1fd9d864f` | `storeOwner`                        | `EmployeeCreate`                                      | `EmployeeForm:25`               |
| `set-employee-work-wallet`      | `PATCH employees/:subjectId/work-wallet`                      | `be9b0293-dfcd-4776-8c5c-9e2a508c6119` | `storeOwner, storeEmployee`         | `EmployeeFindByIdWorkWalletUpdate`                    | `EmployeeProfile:210`           |
| `open-employee-chat`            | `POST employees/:subjectId/social-module/chat`                | `eafd2cc7-fc7d-43cf-b074-b2b1c9e21ec3` | `storeOwner, storeEmployee`         | `EmployeeFindByIdSocialModuleChatOpen`                | `EmployeeProfile:336`           |
| `create-employee-thread`        | `POST employees/:subjectId/social-module/threads`             | `3e032c66-1cfa-4ce7-8b11-818f0eb39f50` | `storeOwner, storeEmployee`         | `EmployeeFindByIdSocialModuleThreadCreate`            | `EmployeeProfile:340`           |
| `join-task-chat`                | `POST crm-module/tasks/:taskId/social-module/chat`            | `8a33b7cc-bbc6-4b99-bdac-d94838e4a080` | `storeStaff, storeTask`             | `CrmModuleTaskFindByIdSocialModuleChatJoin`           | `TaskConversation:29`           |
| `open-order-work`               | `POST orders/:orderId/work`                                   | `cc1820c0-96b5-4933-8f80-7bcb3bdf643f` | `storeStaff, storeOrder`            | `OrderFindByIdWorkOpen`                               | `task/create:45`                |
| `start-work (ask)`              | `POST offers/:offerId/questions`                              | `1b6e7d40-95ce-4c65-9651-8daaff883a3d` | `storeStaff, storeOffer`            | `OfferFindByIdQuestionCreate`                         | `task/create:47`                |
| `start-work (add)`              | `POST offers/:offerId/cart`                                   | `6f21126c-3449-4072-85da-dadac61f7396` | `storeStaff, storeOffer`            | `OfferFindByIdCartAdd`                                | `task/create:48`                |
| `fulfill`                       | `POST orders/:orderId/crm-module/tasks/:taskId/fulfillment`   | `0646adb9-b715-4dd9-b700-242f90ed2f72` | `storeStaff, storeOrder, storeTask` | `OrderFindByIdCrmModuleTaskFindByIdFulfillmentCreate` | `task/detail:82`                |
| `save`                          | `POST crm-module/funnels`                                     | `310af5f4-23b4-499b-a67f-f1b102d17af3` | `storeOwner`                        | `CrmModuleFunnelCreate`                               | `Editor:101–119`                |
| `save-funnel-settings`          | `PATCH crm-module/funnels/:funnelId/settings`                 | `44c8bfbb-f09f-4b81-8147-984816542df5` | `storeOwner, storeFunnel`           | `CrmModuleFunnelFindByIdSettingsUpdate`               | `Editor:101–119`                |
| `save-funnel-stage (создание)`  | `POST crm-module/funnels/:funnelId/stages`                    | `abc094ca-d552-45da-8036-41d4ab3cd1bb` | `storeOwner, storeFunnel`           | `CrmModuleFunnelFindByIdStageCreate`                  | `Editor:101–119`                |
| `save-funnel-stage (изменение)` | `PATCH crm-module/funnels/:funnelId/stages/:stageId`          | `5dfe43b9-54c9-430c-897d-7feb6ad961f7` | `storeOwner, storeStage`            | `CrmModuleFunnelFindByIdStageFindByIdUpdate`          | `Editor:101–119`                |
| `move-funnel-stage`             | `PATCH crm-module/funnels/:funnelId/stages/:stageId/position` | `baff0d82-ed53-41cc-8ebb-9d983afc369b` | `storeOwner, storeStage`            | `CrmModuleFunnelFindByIdStageFindByIdPositionUpdate`  | `Editor:101–119`                |
| `delete-funnel-stage`           | `DELETE crm-module/funnels/:funnelId/stages/:stageId`         | `8e418141-a34a-428b-8010-a61bf1f0cda8` | `storeOwner, storeStage`            | `CrmModuleFunnelFindByIdStageFindByIdDelete`          | `Editor:101–119`                |
| `transition`                    | `POST crm-module/tasks/:taskId/transitions`                   | `2525bd7a-bfb8-4077-9bd8-075b255cc5d6` | `storeManager, storeTask`           | `CrmModuleTaskFindByIdTransitionCreate`               | `task/detail:86, Workspace:163` |
| `assign`                        | `PATCH crm-module/tasks/:taskId/assignee`                     | `bface5ef-29d2-429e-b324-b91373591f6a` | `storeManager, storeTask`           | `CrmModuleTaskFindByIdAssigneeUpdate`                 | `task/detail:78`                |

В `libs/modules/rbac/models/widget/frontend/component/src/lib/singlepage/subject/me/` форму и карточку сотрудника содержат `ecommerce-module/store/employees/{create/EmployeeForm,detail/EmployeeProfile}.tsx`. В `crm-module/` потребители — `task/{create,detail}/ClientComponent.tsx`, `task/detail/TaskConversation.tsx` и `funnel/Editor/index.tsx`. Ещё один переход вызывает `singlepage/subject-me-crm-module-store-workspace/Workspace.tsx`. Серверные потребители включают `tools/testing/framework-agent-services.ts:424,664,738` и `apps/api/specs/scenario/singlepagestartup/youtube-cover/test-utils/funnel.ts:125–136`.

## Code References

Пути ниже отсчитываются от `libs/modules/rbac/models/subject/`. Ссылки на сервисы и контроллеры даны относительно `backend/app/api/src/lib/`.

- `controller/singlepage/index.ts:407–414,670–709,1766–1929` связывает каждый маршрут с обработчиком Startup. `controller/singlepage/ecommerce-module/store/input.ts:16–36` разбирает строгую схему и отклоняет повторение ID из пути. Для удаления этапа ревизия передаётся в query. Поле `kind` в ответе описывает результат. Для создания воронки оно задаёт вид воронки.
- `service/singlepage/index.ts:679–765` выбирает отдельные операции Startup. В `service/singlepage/ecommerce/store/employees/index.ts:49–61,160–198,585–665` сотрудника определяют по ID Subject агента, его профилю и единственному магазину с `crm-agent`. Создание и повтор с тем же ключом выполняются под блокировкой.
- `service/singlepage/ecommerce-module/store/id/employee/id/work-wallet/update.ts:12–21` проверяет владельца и агента до входа в `service/singlepage/billing/work-payment/index.ts:128–190`. После ожидания блокировки кошелька сервис проверяет банк и личные счета агента. Связи владельца и агента с магазином здесь повторно не читаются. Операция меняет назначение для выплат, списания по счёту магазина нет.
- `service/singlepage/crm/funnel/access.ts:8–13` блокирует связь и вызывает `storeAccess.access`. В `service/singlepage/ecommerce/store/access.ts:80–114` эта проверка допускает менеджера. Входной маршрут требует владельца. Понижение владельца до менеджера между проверками меняет результат этих двух правил.
- `service/singlepage/crm/task/access.ts:10–49` исключает учебные задачи и проверяет доступ управляющего, назначенного исполнителя или участника чата. В `service/singlepage/ecommerce-module/store/id/crm-module/task/id/{assignee/update,transition/create}.ts` права повторно проверяются под блокировкой задачи. `service/singlepage/ecommerce/order/work/index.ts:787–855` сверяет заказ, назначение и ключ повтора.

## Architecture Documentation

В SDK за пути отвечает `sdk/model/src/lib/ecommerce-store-paths.ts:146–253`, за публикацию методов — `sdk/client/src/lib/singlepage/index.ts:1626–1642` и `sdk/server/src/lib/singlepage/index.ts:1802–1818`. Клиент вызывает HTTP-метод с `clientHost`, после успеха обновляет список и запросы магазина (`sdk/client/src/lib/singlepage/ecommerce-module/store/utils.ts:119–164`). Для второй сессии действует журнал Consistency. У карточки сотрудника в списке резервных тем есть `social.profiles-to-chats`, связи кошельков отсутствуют.

В `libs/modules/rbac/models/permission/backend/repository/database/src/lib/data/54679a79-5628-4c21-b02f-dd544b153f50.json` старый POST архивирован. Удаление файла само по себе не отзывает доступ на получателе. В `apps/api/src/db/seed.ts:72–121` права загружаются до связей в одной транзакции. `libs/shared/backend/api/src/lib/repository/database/transfer.ts:160–166,292–396` учитывает локальные ID и версии записей. Сопоставление Permission по типу, методу и пути сохраняет связь с конкретным действием. Ограничения проекта на прежний общий путь автоматически в 17 разных правил не преобразуются.

## Historical Context (from thoughts/)

[Описание PR #614 в ревизии слияния](https://github.com/singlepagestartup/singlepagestartup/blob/e6fa4e411d21e7461a22d1b00acc7e29e6015bb9/thoughts/shared/prs/singlepage/614_description.md#L16-L71) фиксирует перенос маршрутов #612 в #609. Проверки списка заказов, удаления этапа и смены владельца есть в `apps/api/specs/scenario/singlepagestartup/issue-609/store-wallets/scenario.spec.ts:1156–1409`. Сценарий `issue-418/stage-pricing/scenario.spec.ts:123–135,220–246` обращается к сервису выплат напрямую.

## Related Research

[Задача #612](../../tickets/singlepage/ISSUE-612.md) и [исследование #609](https://github.com/singlepagestartup/singlepagestartup/blob/e6fa4e411d21e7461a22d1b00acc7e29e6015bb9/thoughts/shared/research/singlepage/ISSUE-609.md).

## Open Questions

На момент исследования в сценариях не было совместной проверки разных разрешений двух владельцев на создание сотрудника и выбор кошелька, смены роли во время ожидания блокировки, изолированного изменения правила выплат в Startup и обновления открытой карточки во второй сессии. Результаты этих проверок для текущей ревизии пока неизвестны.
