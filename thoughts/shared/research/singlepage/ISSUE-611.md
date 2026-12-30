---
issue_number: 611
repository: singlepagestartup
date: 2026-12-30
revision: 72d0cdb893
---

# Семь рабочих страниц

[Задача](../../tickets/singlepage/ISSUE-611.md) · [Процесс](../../processes/singlepage/ISSUE-611.md)

## Дизайн

В `apps/studio/workspace/design/singlepage.md:55–101` уже заданы шрифт Onest, ширина 1280, шаги полей 16/24/32, заголовок 30/36, скругление 16 и внутренний отступ 20. В `singlepage/layout.yaml:9–50` есть категории для ввода, вывода данных и обратной связи. `interface-kit/DataDisplay.tsx:205–341` показывает сортировку, выделение и фильтр. Карточки в `content-blocks/Cards.tsx:201–253` показывают витрину. Разработчику кабинета нужны также образцы для шапки с действием, строки заказа, рабочих карточек и числовой таблицы с мобильным представлением.

В `tools/studio/design/specimens.ts:187,296–305,343–346` проверка состава зависит от языка заголовков. Подмена содержимого DataDisplay пустой строкой при чтении показала ноль замечаний в русском документе и шесть после нормализации заголовков. В `tools/studio/workspace/headings.ts:818–830` есть общий преобразователь.

## Studio и Host

В реестре `apps/studio/modules/host/page/singlepage/variants.ts:1–44` есть настройки, пополнение и разговор с выбранной веткой. Остальные экраны представлены частями. В просмотренной сборке на 390 и 1500 px страница Tokens не содержит поля суммы, кнопка новой статьи не открывает редактор, а чат открывается с выбранной беседой и кнопкой входа. На сайте после #609 адрес счёта изменён в записи Host `5d3846be-b012-4499-87e8-0b68d43f2b77`. Пункт меню в `libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/me/account-menu-default/ClientComponent.tsx:176` подтверждает этот адрес.

| Путь с префиксом языка                | Что восстановить в Studio           | Сценарий проверки                                   |
| ------------------------------------- | ----------------------------------- | --------------------------------------------------- |
| /crm/workspace                        | Список перед доской задач           | Создать, выбрать, открыть магазин                   |
| /rbac/subjects/publications           | Список и существующий редактор      | Открыть черновик, изменить, вернуться               |
| /rbac/subjects/settings               | Исправить единственное число в пути | Профиль, аватар, вход, сохранение, выход            |
| /ecommerce                            | Вместо одной справки показать форму | Сумма, валюта, магазин, расчёт, следующий шаг       |
| /rbac/subjects/billing-module/wallets | Личный счёт и операции              | Валюты, перевод, обмен, курсы, настройки, нет банка |
| /social/chats                         | Список без выбранной ветки          | Поиск, выбор, возврат на телефоне                   |
| /rbac/subjects/orders                 | Список и детали                     | Сверить номер, позиции, дату, количество и итог     |

`apps/studio/modules/host/layout/singlepage/website/ClientComponent.tsx:92` владеет главным ориентиром. Повторный main в виджете ломает навигацию. Модули и Workspace изолированы по `apps/studio/README.md:311–399`. Записи и связи остаются в Host, Studio оперирует локальными примерами.

## Ограничения проверки

В подключённой базе у шести страниц гостевой GET связи страницы с макетом возвращает 403. Host без доступного макета отдаёт пустую страницу с HTTP 200. Исключение из семи экранов — личные счета. Это предшествует работе по #611. Проверить доступные страницы отдельно от автономных примеров, зафиксировать недоступные состояния. Права и seed остаются у команды, отвечающей за доступ.

## Карта компонентов и записей

Ревизия `72d0cdb893`. В таблице приведены первые восемь символов UUID из JSON в `libs/modules/<module>/{models,relations}/<entity>/backend/repository/database/src/lib/data/`. PL означает PagesToLayouts, PW — PagesToWidgets, WE — WidgetsToExternalWidgets. В последней колонке указаны внешние Widget RBAC и связанное оформление Website Builder. У всех трёх макетов вариант `default`.

| URL без локали                        | Page → PL → Layout             | PW → Widget → WE               | Виджет RBAC → оформление                                                                           |
| ------------------------------------- | ------------------------------ | ------------------------------ | -------------------------------------------------------------------------------------------------- |
| /crm/workspace                        | d36e601f → 38630f0a → 288ea6c6 | 6eebd42a → ac75d9e8 → c878d7c2 | af055ecc subject-me-crm-module-store-workspace → e6defe65 content-ecommerce-default                |
| /rbac/subjects/publications           | 16c67900 → 05f9ff59 → 288ea6c6 | e409ef05 → a8e565b5 → 0f03622d | 070874dc subject-me-blog-module-publication-workspace → 9b34f7fd content-ecommerce-default         |
| /rbac/subjects/settings               | 8ecbd2e4 → c6fb777e → 54169e94 | da7b89c1 → 48fdb9cc → 4141d0d1 | 5ba75ff3 subject-me-profile-settings, собственный экран                                            |
| /ecommerce                            | 563182ee → 43edc5b9 → 288ea6c6 | 980a497a → a1dafd64 → 78e95b30 | 9f135202 subject-me-ecommerce-module-token-find → abe23c8e content-ecommerce-default               |
| /rbac/subjects/billing-module/wallets | 5d3846be → 7909e9d6 → 54169e94 | 88c1821a → a24a380d → 4a9d93b2 | 0add1c5d subject-me-wallet-accounts → a8b18333 content-wallet-accounts                             |
| /social/chats                         | f6ca9dac → 46d7d139 → 9c39258b | 508177bc → 88510a3e → 08bc0561 | 8127615e subject-me-social-module-profile-chat-list-default → 048126f2 content-social-chat-default |
| /rbac/subjects/orders                 | 5ada11a9 → be4b7d1f → 54169e94 | 6b3e7dfe → 5704e82a → dd5f8abc | 0d92460a subject-me-customer-orders → bcaddbdc content-ecommerce-default                           |

На /ecommerce действуют также WE 3457f036 с заголовком Website Builder 9abcb66a, WE 24dc0de9 с каталогом RBAC 92f20588 и второе размещение 984a4c24 → 9be68bba → feea8a5f → Ecommerce 6b47aa01 с категориями. Размещение dfaa852f списка магазинов скрыто. У /social/chats/[social.chats.id] отдельная страница 3fdabcf4 с активным размещением f4012e3f и виджетом переписки 7f793db1. Список там подключается из переписки. Детали заказа открываются на странице 587db045 через f6362e0a и fce8800d.

## Как собирается страница

Здесь H означает `libs/modules/host`, W — `libs/modules/rbac/models/widget/frontend/component/src/lib/singlepage`, S — `libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage`, D — `libs/modules/website-builder/models/widget/frontend/component/src/lib/singlepage`.

- `H/models/page/frontend/component/src/lib/singlepage/default/Component.tsx:22–110` помещает PW внутрь PL. Основной ориентир принадлежит `H/models/layout/frontend/component/src/lib/singlepage/default/Component.tsx:60`. `H/models/widget/frontend/component/src/lib/singlepage/default/Component.tsx:21–52` выбирает сохранённые связи. `H/relations/widgets-to-external-widgets/frontend/component/src/lib/singlepage/default/rbac/Component.tsx:9–54` разрешает параметры URL, передаёт явные ID и выбирает сохранённый вариант.
- 30 декабря проверены ответы работающих Host 3001 и API 4000 для гостя. У шести маршрутов HTML вернулся с HTTP 200 и без main, GET /api/host/pages-to-layouts/{id} дал 403. У счетов по актуальному адресу есть main и GET 200. Адрес из задачи /ru/rbac/subjects/wallets даёт 404 после #609, см. `H/models/page/backend/repository/database/src/lib/data/5d3846be-b012-4499-87e8-0b68d43f2b77.json:12` и `S/me/account-menu-default/ClientComponent.tsx:176`.
- Публичные шаблоны SSR читаются гостевым SDK, текущий пользователь монтируется в клиентском слоте позднее. См. `.agents/contracts/engineering/frontend-components.md:338–364,489–510`. Полноценные пары снимков на этих шести маршрутах зависят от разрешённого чтения размещений в используемой установке. Доступ, данные и кэш не менялись.

## Точки переноса после сравнения Studio

1. Компании. `W/subject-me-crm-module-store-workspace/Stores.tsx:27–83,95–153` выводит «Компании», «Создать компанию», количество товаров и сотрудников, пустое состояние и повтор чтения. `primitives.tsx:22–34` задаёт вложенные панели. Сохранить `ecommerceModuleStoreFind`, /crm/workspace/new и переход в /ecommerce/stores/{slug} из `W/subject/me/ecommerce-module/store/paths.ts:12–29`. Для списка нужен один ряд заголовка с основным действием и одна панель с разделителями.
2. Публикации. `D/content-ecommerce-default/Component.tsx:19–49` показывает заголовок над вложенной панелью. `W/subject/me/blog-module/article/publication/workspace/ClientComponent.tsx:92–149` содержит переключатель профиля, действие создания и список. Согласовать общую строку заголовка и действия, сохранить `Scope.tsx:67,100`, `publicationWorkspace`, ссылки `publicationHref`, удаление и возврат из редактора. Не менять глобально все страницы с тем же вариантом Website Builder.
3. Настройки. `W/subject-me-profile-settings/ClientComponent.tsx:26–47,58–109,115–196` задаёт max-w-6xl, заголовок 3xl/4xl, выход, боковую навигацию и мобильный select. Сохранить redirect, authenticationLogout, аватар и профиль, способы входа, ссылки и разделы покупок и конфиденциальности. Другие страницы используют max-w-7xl.
4. Пополнение. `W/subject-me-ecommerce-module-token-find/Content.tsx:10–39,91–143` и `ClientComponent.tsx:26–80` выбирают предложение банка и переход к счетам. `S/ecommerce-module/order/create-default/ClientComponent.tsx:785–800` задаёт сумму. `S/me/ecommerce-module/product/checkout-default/ClientComponent.tsx:143–161,209–234,487–495` ограничивает выбор личным счётом и допустимым провайдером. Согласовать краткий заголовок с предложениями, формой и условиями. Оставить расчёты и выбор получателя у владельца.
5. Счета. `W/subject/me/billing-module/wallet/accounts/WalletRoute.tsx:18–44,64–109,126–158,185–218` различает личные счета и счета компаний, сохраняет валюту, обрабатывает 401/403. Заголовок «Личные счета» в `WalletHeader.tsx:18–24` передаётся слотом в `D/content-wallet-accounts/Component.tsx:22–37`. `WalletList.tsx:162–202` показывает таблицу, банк и сумму. Сохранить создание, историю, отсутствие банка, курсы, настройки, разделение расчёта и подтверждения перевода и обмена.
6. Чаты. `S/social-module/profile/chat/list/default/ClientComponent.tsx:48–100,131–163` авторизует создание, различает пустой список и поиск без результатов. `libs/shared/ui/adapter/src/lib/chat-workspace/Navigation.tsx:37–82` применяет text-base и возвращает фокус после Escape. Сохранить компактный h2 в переписке, основной h1 сделать заметнее, оставить две панели на широком экране и переключение на телефоне. См. `S/social-module/profile/chat/overview/default/ClientComponent.tsx:1161–1263`.
7. Заказы. `S/me/ecommerce-module/order/list/customer-default/client.tsx:30–80` читает `ecommerceModuleOrderList` с историей по 20 строк, `Component.tsx:14–29` строит переход и пустое состояние. `S/me/ecommerce-module/order/OrderCard.tsx:23–96` выводит статус, дату, количество и точные цены. Согласовать заголовки, суммы и разделители, сохранить поведение без сохранённых строк и доступ к деталям и чеку.
