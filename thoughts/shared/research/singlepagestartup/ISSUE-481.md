---
date: 2026-12-20T14:21:46Z
researcher: flakecode
git_commit: bd72383cf3e85f403afd0e46a671fc36760a5480
branch: HEAD (detached, local main)
repository: singlepagestartup
topic: "Согласовать основную область страницы между Layout и виджетами"
tags: [research, codebase, host, layout, widget, accessibility, startup, studio, frontend-structure, sdk, code-review]
status: complete
last_updated: 2026-12-20
last_updated_by: flakecode
---

# Research: Согласовать основную область страницы между Layout и виджетами

- **Date**: 20 декабря 2026
- **Researcher**: flakecode
- **Git Commit**: `bd72383cf3e85f403afd0e46a671fc36760a5480`
- **Branch**: detached HEAD, совпадает с локальной `main`
- **Repository**: singlepagestartup
- **Issue**: [#481](https://github.com/singlepagestartup/singlepagestartup/issues/481)

## Research Question

Кто создаёт основную область HTML-документа в SPS, как она соотносится с общими навигацией и подвалом и почему её нет на главной, хотя справка и часть кабинета имеют собственный `<main>`? Элемент `main` обозначает основное содержимое и даёт пользователю вспомогательных технологий ориентир для навигации. Условие задачи — одна видимая основная область на каждом экране, без вложенных и дублирующих `main`. Исследование охватывает публичные и авторизованные Page, наследование Startup и соответствующие представления Studio.

Это прежде всего задача доступности и семантической разметки HTML. [W3C WAI](https://www.w3.org/WAI/ARIA/apg/patterns/landmarks/examples/main/) описывает `main` как ориентир основной области документа. [Google Search Central](https://developers.google.com/search/docs/fundamentals/get-started-developers) рекомендует смысловую разметку, а отдельного доказательства влияния `main` на позиции SPS в поиске нет. В замере #478 главная получила Accessibility 98 и SEO 100 при отсутствии `main` (`ISSUE-478.md:58–82`).

## Summary

Host Page передаёт в Layout три узла: общий верхний слот `before`, содержимое Page из связанных Widgets и нижний слот `after`. В текущем `Layout default` центральный контейнер — `div`. Главная по графу сохранённых записей состоит из секций и не получает `<main>` ни от Page, ни от Layout, ни от её известных вариантов Widget. Это согласуется с результатом Lighthouse в #478.

В production-реестрах обнаружены четыре прикладных Widget, которые самостоятельно выводят `<main>`: Website Builder `content-help-default`, `content-authentication-default`, `content-wallet-accounts` и RBAC `subject-me-profile-settings`. Последний монтирует свою основную область только после успешного чтения сессии. Если добавить `main` вокруг центрального слота Layout, при успешном отображении каждого из этих четырёх вариантов появится вложенный `main`.

В локальном снимке `/ai-chat/help` сохранена комбинация из трёх уже снятых базовых вариантов. Неизвестный вариант Widget возвращает пустой Fragment. Наличие `main` у действующего `content-help-default` поэтому не подтверждает наличие этой области у справки в установленном проекте. Сначала нужно знать действительные значения записей и состав Startup-реестров установки.

Уточнение области задачи от владельца, 20 декабря 2026 года. Продукт AI Chat больше не входит в актуальное направление SPS. Его собственные маршруты, компоненты, данные и прототипы подлежат удалению. Сведения о сохранившихся именах в настоящем исследовании описывают состояние исходной ревизии. Для #481 остаются актуальны общие компоненты SPS, используемые на поддерживаемых страницах, включая переиспользуемое представление справки, если оно используется в действующей композиции.

Исследованы исходники, зарегистрированные варианты и JSON-снимки на указанном коммите, а также результаты прежнего аудита #478. Данные работающей БД, DOM браузера, дерево доступности, клавиатура и Lighthouse для этой ревизии ещё не проверены. В выделенном checkout отсутствуют `node_modules` и собранный Host. Тяжёлые установки и запуск серверов для этапа исследования исключены условиями задачи.

## Detailed Findings

### 1. Как Host собирает страницу из Layout и Widgets

| Участок | Текущее поведение |
| --- | --- |
| Next.js language layout | Создаёт `html`, `body`, инициализацию сессии и общий `div` вокруг маршрута. `apps/host/app/[language]/layout.tsx:55–77` |
| Динамический маршрут Host | Рендерит Admin соседним компонентом, затем Page с `variant="document"`, URL, языком и `isServer={true}`. `apps/host/app/[language]/[[...url]]/page.tsx:31–45` |
| Page document | Серверный SDK читает Page через `resolvePageSeo`; загруженная Page рендерится своим сохранённым вариантом с `dataSource="props"`. `libs/modules/host/models/page/frontend/component/src/lib/singlepage/document/server.tsx:7–20`, `Component.tsx:14–21` в той же папке. Вариант `noindex` использует `default` (`singlepage/noindex/Component.tsx:1–5`). |
| Page default | Корневой `div`. Выбирает `pages-to-layouts` с `variant=default`; для каждой связи формирует `before`, `after` и `children` из `pages-to-widgets`. `libs/modules/host/models/page/frontend/component/src/lib/singlepage/default/Component.tsx:8–112` |
| pages-to-layouts | Читает точный Layout по `layoutId`, передаёт сохранённый вариант, `before`, `after` и `children`. `libs/modules/host/relations/pages-to-layouts/frontend/component/src/lib/singlepage/default/Component.tsx:18–54` |
| Layout default | Внешний `div`, `before`, центральный `div` с `children`, `after`. Если отдельный слот не передан, Layout самостоятельно читает `layouts-to-widgets` с `default` или `additional`. `libs/modules/host/models/layout/frontend/component/src/lib/singlepage/default/Component.tsx:7–113` |
| Host Widget | Выбирает связи `widgets-to-external-widgets` по собственному ID, сортирует по `orderIndex`, затем ID. `libs/modules/host/models/widget/frontend/component/src/lib/singlepage/default/Component.tsx:18–61`. Связь выбирает модуль по `externalModule`, включая Website Builder, RBAC и Startup (`libs/modules/host/relations/widgets-to-external-widgets/frontend/component/src/lib/singlepage/default/Component.tsx:28–74`). |

Текущая композиция Host Page в сокращённом виде:

```text
body
  Admin (отдельный соседний компонент)
  Page document → Page default/noindex (div)
    для каждой pages-to-layouts default
      Layout (div)
        before ← layouts-to-widgets default (например, header/nav)
        div ← pages-to-widgets → Host Widget → внешний Widget
        after ← layouts-to-widgets additional (например, footer)
```

Layout получает готовые JSX-слоты, у него нет prop текущего URL. Это зафиксировано в `libs/modules/host/models/layout/README.md:8–13`. Для общего верхнего слота Page удерживает `aria-hidden` placeholder на время чтения первого вложенного Widget (`Page/default/Component.tsx:116–179`), а Layout при наличии `children` и `after` задаёт центральному `div` минимальную высоту (`Layout/default/Component.tsx:60–70`). Загрузка, ошибки SDK и переход на клиентскую ветку могут менять состав реально отображаемых узлов.

У Layout зарегистрированы `default`, `hidden`, `find` и административные варианты (`libs/modules/host/models/layout/frontend/component/src/lib/singlepage/variants.ts:14–28`). Базовый пользовательский Layout один; Startup-реестр Layout на текущей ревизии пуст (`libs/modules/host/models/layout/frontend/component/src/lib/startup/variants.ts:1`).

Снимки Host содержат 84 записи Page, 84 связи `pages-to-layouts` с `variant=default` и шесть Layout с `variant=default`. У каждой Page ровно одна связь с Layout. Этот результат получен сопоставлением полей `id`, `pageId` и `layoutId` в JSON-файлах `libs/modules/host/models/{page,layout}/backend/repository/database/src/lib/data/` и `libs/modules/host/relations/pages-to-layouts/backend/repository/database/src/lib/data/`.

Таблица `pages-to-layouts` допускает несколько строк для одного `pageId` (`libs/modules/host/relations/pages-to-layouts/backend/repository/database/src/lib/schema.ts:10–26`). Page выполняет `map` по этим строкам (`Page/default/Component.tsx:44–109`). Следовательно, при двух разрешённых связях повторятся содержимое Page и Layout, включая оба общих слота. При нуле видимых связей останется пустой внешний `div`. Снимки таких случаев не содержат. Значение `hidden` в реестре возвращает `null` до запуска readers и вложенных компонентов (`.agents/contracts/engineering/frontend-components.md:119–123`).

### 2. Главная SPS

Запись Page с URL `/` находится в `libs/modules/host/models/page/backend/repository/database/src/lib/data/c9d1562a-ff09-4381-a46d-23d67fa62643.json:26,31`. Связь `libs/modules/host/relations/pages-to-layouts/backend/repository/database/src/lib/data/c13de201-702a-4f6f-95d5-cb6372bb4181.json:8–9` ведёт к Layout `framework-reviewed-layout`.

- В верхнем слоте сохранён `navbar-default`; он выводит `<header>` и `<nav>` (`libs/modules/website-builder/models/widget/frontend/component/src/lib/singlepage/navbar-default/ClientComponent.tsx:31–57`).
- В нижнем слоте — `footer-default`, выводящий `<footer>` (`libs/modules/website-builder/models/widget/frontend/component/src/lib/singlepage/footer-default/Component.tsx:57–177`), и RBAC `subject-ecommerce-module-service-consultant-default` со связанным `content-consultant`. Записи `layouts-to-widgets` в одноимённой директории данных имеют ID `cd9df509-353c-406b-b316-8c72cd859172`, `f7213b1a-858b-4653-be16-3ff207b6ce7f`, `df4a039f-bf50-42a1-a1b6-2a51cef78c4e` (`:5–9` в каждом JSON).
- Центральный Host Widget связан с девятью экземплярами: `content-hero`, `content-showcase`, Blog `article-find-grid`, `content-steps`, двумя `content-cta`, `content-project-context`, Blog `article-find-guides` и `content-faq`. Действующие презентации используют секционные или нейтральные контейнеры. Сохранённый `content-project-context` отсутствует в текущем production UI registry (`libs/modules/website-builder/models/widget/backend/repository/database/src/lib/data/296a384b-520a-4793-9d0e-150885a476e3.json:19`; `libs/modules/website-builder/models/widget/frontend/component/src/lib/singlepage/variants.ts`).

Публичный URL получает языковой префикс через Host proxy (`apps/host/proxy.ts:153–181`). Для `/ru` и `/en` граф Page и Layout общий. При данном графе и базовых реестрах `<main>` не появляется. Свежего измерения опубликованного сайта нет.

### 3. Прикладные виджеты с собственной основной областью

Поиск буквальных `<main>` и `role="main"` по production JSX в `apps/host`, `libs/modules` и `libs/shared` выявил четыре пользовательских Widget с таким корнем или внутренним контейнером. Явный `role="main"` в проверенном коде пользовательских компонентов не найден.

| Модуль и вариант | Источник и условие |
| --- | --- |
| Website Builder `content-help-default` | `libs/modules/website-builder/models/widget/frontend/component/src/lib/singlepage/content-help-default/Component.tsx:13–77`. После разрешения связанного Widget включает заголовок, форму в `children` и боковую справочную область. |
| Website Builder `content-authentication-default` | `libs/modules/website-builder/models/widget/frontend/component/src/lib/singlepage/content-authentication-default/Component.tsx:15–117`. После получения презентационного Widget содержит форму, иллюстрацию и дополнительные ссылки. |
| Website Builder `content-wallet-accounts` | `libs/modules/website-builder/models/widget/frontend/component/src/lib/singlepage/content-wallet-accounts/Component.tsx:19–86`. Содержит локальный заголовок, счета и слоты; основной контейнер присутствует и при разрешённом Widget без `slots.walletAccounts`. |
| RBAC `subject-me-profile-settings` | `libs/modules/rbac/models/widget/frontend/component/src/lib/singlepage/subject-me-profile-settings/ClientComponent.tsx:26–36,75–219`. Только при `data && authenticated` монтирует `Settings` с `<main>`, локальным заголовком, навигацией по настройкам и активным разделом. |

Любая из указанных четырёх композиций при появлении `main` в центре Layout получит вложенные области. Если один из таких Widget окажется в каждом из нескольких Page placements, возможны и соседние области. Это следует из JSX; такие произвольные комбинации в браузере не воспроизводились.

Обычная композиция чат-экрана использует Website Builder `content-social-chat-default` с `div` (`libs/modules/website-builder/models/widget/frontend/component/src/lib/singlepage/content/social/chat-default/Component.tsx:6–19`). Магазинные настройки и счета используют `content-ecommerce-default` с `section` (`libs/modules/website-builder/models/widget/frontend/component/src/lib/singlepage/content-ecommerce-default/Component.tsx:12–46`). Поэтому наличие `main` у настроек личного профиля и личных кошельков нельзя переносить на все экраны кабинета.

### 4. Справка AI Chat и состояние сохранённых вариантов

Граф `/ai-chat/help` в репозиторных данных:

| Запись и связь | Сохранённое значение |
| --- | --- |
| `libs/modules/host/models/page/backend/repository/database/src/lib/data/01f39ad8-5b96-4121-adc1-2a79951c0e2a.json:38,43` | `/ai-chat/help`, `noindex` |
| `libs/modules/host/relations/pages-to-layouts/backend/repository/database/src/lib/data/b82ab0db-04a2-4807-9ad7-4614b31bb2a8.json:8–9` | `ai-chat-layout` |
| `libs/modules/host/relations/pages-to-widgets/backend/repository/database/src/lib/data/df42a8e0-2e5b-4cf4-aa48-f34b2e89a57a.json:8–9` → `libs/modules/host/relations/widgets-to-external-widgets/backend/repository/database/src/lib/data/62e6ca8b-f720-463b-8623-1c4d231886d7.json:8–10` | Точный RBAC Widget |
| `libs/modules/rbac/models/widget/backend/repository/database/src/lib/data/05990ce8-0b96-498f-bad2-2dbed3fa628b.json:9` | `subject-me-crm-module-form-support-ai-chat` |
| `libs/modules/rbac/relations/widgets-to-website-builder-module-widgets/backend/repository/database/src/lib/data/03e6c423-0749-4e4f-bc0a-d0e188ef9c89.json:8–9` → `libs/modules/website-builder/models/widget/backend/repository/database/src/lib/data/891660ec-0b4d-4051-b595-e3f0debcefaa.json:19` | `content-ai-chat-help` |
| `libs/modules/website-builder/models/widget/backend/repository/database/src/lib/data/e87a5a6d-0a5d-4b42-a598-f62489df5022.json:10` | Верхний слот `navbar-ai-chat`; нижний — зарегистрированный `footer-ai-chat`. |

Три имени (`subject-me-crm-module-form-support-ai-chat`, `content-ai-chat-help`, `navbar-ai-chat`) сняты с базовых production-реестров. Их соответствия документированы в `libs/modules/rbac/models/widget/README.md:80–93` и `libs/modules/website-builder/models/widget/README.md:150–162`: `subject-me-crm-module-form-request-create`, `content-help-default` и `navbar-default`. Разрешена регистрация прежнего имени в Startup. В текущем checkout реестры Startup пусты, а `frontend/component/src/lib/index.tsx:4–13` обоих моделей Widget возвращает пустой Fragment при неизвестном ключе. Поэтому данный снимок справки при базовых реестрах приводит к отсутствию старого Widget. Работающая установка может содержать уже обновлённые записи или собственные переопределения.

Действующая RBAC реализация `subject-me-crm-module-form-request-create/ClientComponent.tsx:9–126` читает ровно одну связь с презентационным Widget и точные связи к CRM Form. Внутри слота она монтирует Subject `me-crm-module-form-request-create`; при некорректном графе показывает `role="alert"`. Стандартный RBAC relation renderer передаёт точному Website Builder Widget сохранённый вариант, `dataSource="props"`, `slots` и `children` (`libs/modules/rbac/relations/widgets-to-website-builder-module-widgets/frontend/component/src/lib/singlepage/default/Component.tsx:14–49`). Вариант `content-help-default` выводит свой `main`, если дошёл до отображения презентации. Если отсутствует сама связь с презентацией, остаётся сообщение об ошибке без этого `main`.

### 5. Кабинет, аутентификация и другие маршруты

| URL в snapshot (без языкового префикса) | Граф и текущая основная область |
| --- | --- |
| `/rbac/subjects/settings`, `/ai-chat/settings` | Page `8ecbd2e4-c3ce-41f6-b8a2-099363bdc6f9` и `a22958f9-92e8-4231-b992-81672bd57dfc` (поле `url`, `:38` каждого файла). Связи `pages-to-widgets` `63eb8b35-a776-497b-96f9-b1b96a070d98` и `da7b89c1-5acc-4293-9402-af3233edbe60` ведут к одному Host Widget. Связь `widgets-to-external-widgets` `4141d0d1-56b2-4026-a09c-2c342d206f50.json:8–10` ведёт к RBAC `5ba75ff3-1e83-4a3a-a5f3-c17825f8411f.json:9`, `subject-me-profile-settings`. Его `main` зависит от сессии. |
| `/rbac/subjects/wallets` | Page `d4c16254-d019-4950-a853-5812d2aea389.json:12`; RBAC `subject-me-wallet-accounts` → Website Builder `content-wallet-accounts` по связи `libs/modules/rbac/relations/widgets-to-website-builder-module-widgets/backend/repository/database/src/lib/data/c8de8099-cc22-455c-b155-f1a6461e2e5b.json:8–9`. RBAC ждёт подтверждённую сессию; затем формирует слоты для Widget (`libs/modules/rbac/models/widget/frontend/component/src/lib/singlepage/subject/me/billing-module/wallet/accounts/ClientComponent.tsx:24–44,516–603`). |
| `/ai-chat/create-account`, `/ai-chat/forgot-password`, `/ai-chat/reset-password`, `/rbac/subject/authentication/email-and-password` и его `/registration`, `/forgot-password`, `/reset-password` | Четыре действующих RBAC `subject-me-authentication-*-default` связаны с Website Builder `content-authentication-default`. Записи презентации `df6b9acf-ec77-42c2-b03e-1d8200d5a73c`, `275d1153-64b0-4d6e-9f32-9b58bf97734a`, `3b070e6b-23b1-483c-a87a-8f7a7f1c4f25`, `33a11318-6533-4d6c-b9e0-28d973fbf9c5` (`:19` в каждом JSON). Subject-форма имеет корневой `section` (`libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/authentication/email-and-password/form-default/ClientComponent.tsx:121–134`). |

При ожидании и отсутствии аутентифицированного Subject в настройках `Settings` не монтируется. Поведение reader при истёкшей и недоступной сессии описано в `libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/authentication/me-default/client.tsx:149–197`. Для кошельков SDK-загрузка и Skeleton также меняют видимый результат. Подпись `role="alert"` или `role="status"` сама по себе не создаёт основную область.

Admin V2 использует отдельный маршрут `apps/host/app/[language]/admin/[[...url]]/page.tsx:10–22` и собственные `main` в модульных overview (например, `libs/modules/agent/frontend/component/src/lib/admin-v2/overview/Component.tsx:9–18`) и в страницах `apps/host/src/components/admin-v2/settings-page/Component.tsx:15`, `account-settings-page/ClientComponent.tsx:391`. Локализованный 404 загружает Page `/404`; при отсутствии записи показывает `div` (`apps/host/app/[language]/not-found.tsx:11–38`). Общий контейнер в языковом Next.js layout затронул бы оба маршрута, включая самостоятельный `main` админки. Глобальные `global-error` и `global-not-found` сами выводят `html`, `body` и `main` (`apps/host/app/global-error.tsx:20–39`, `apps/host/app/global-not-found.tsx:7–17`).

### 6. Studio и проектные варианты Startup

Studio собирает независимые демонстрационные компоненты и данные (`apps/studio/README.md:3–13,52–66,339–352,526–536`). В Studio распределение основной области уже отличается от production.

| Композиция Studio | Кто выводит `main` |
| --- | --- |
| Главная / Framework | Page root (`apps/studio/modules/host/page/singlepage/root/Component.tsx:28–54`); Framework Landing с `href="#cf-main"` и `main id="cf-main" tabIndex={-1}` (`apps/studio/modules/host/page/singlepage/framework/Landing.tsx:57–70`). Website Layout содержит navbar, центральный `div` и footer (`apps/studio/modules/host/layout/singlepage/website/Component.tsx:63–95`). |
| Справка AI Chat | RBAC Widget собирает Website Builder help со слотом формы (`apps/studio/modules/rbac/widget/singlepage/subject-me-crm-module-form-support-ai-chat/Component.tsx:10–24`). `apps/studio/modules/website-builder/widget/singlepage/content/ai-chat/help/Component.tsx:26–67` выводит собственный `main`. |
| Вход / регистрация | `apps/studio/modules/website-builder/widget/singlepage/content/authentication/split/Component.tsx:33–60` содержит `main`. |
| Настройки обычного аккаунта | Page оборачивает Widget своим `main` (`apps/studio/modules/host/page/singlepage/rbac-module-subject-me-settings/Component.tsx:10–24`). |
| Настройки AI Chat | Page помещает RBAC Widget в dashboard Layout с `div` (`apps/studio/modules/host/page/singlepage/rbac-module-subject-me-settings-ai-chat/Component.tsx:11–26`, `apps/studio/modules/host/layout/singlepage/ai-chat-dashboard/Component.tsx:20–47`). Корень RBAC settings — `section` (`apps/studio/modules/rbac/widget/singlepage/subject-me-profile-settings/Component.tsx:121–134`). В этой цепочке отдельного `main` нет. |
| Личные кошельки | Website Builder Widget создаёт `main` (`apps/studio/modules/website-builder/widget/singlepage/content-wallet-accounts/Component.tsx:4–37`). |

Отдельный Workspace-прототип Framework тоже содержит skip link и `main` (`apps/studio/workspace/products/singlepage/singlepagestartup/website/Landing.tsx:134–147`). Workspace AI Chat размещает skip link в `apps/studio/workspace/products/singlepage/ai-chat/website/Preview/components/host/layout/singlepage/ai-chat-landing/Component.tsx:20–35` и основной контейнер в `apps/studio/workspace/products/singlepage/ai-chat/website/Preview/components/host/page/singlepage/ai-chat/Component.tsx:13–23`. Эти представления используют независимые данные и не устанавливают DOM соответствующего Host URL.

В production проверены 185 файлов `libs/modules/*/{models,relations}/*/frontend/component/src/lib/startup/variants.ts`: в каждом `export const variants = {};`. Единый реестр Layout и Widget собирается `singlepage → startup`, совпадающий ключ заменяется проектным. Это видно в `libs/modules/host/models/layout/frontend/component/src/lib/variants.ts:1–7` и `interface.ts:1–9` в той же папке, а также аналогичных файлах Website Builder Widget. В Host adapter Website Builder существует вложенный реестр `libs/modules/host/relations/widgets-to-external-widgets/frontend/component/src/lib/singlepage/default/website-builder/widget/variants.tsx:1–7`. Он нужен, в частности, проектному navbar, использующему Host account/cart, как описано в Website Builder Widget README (`:150–162`). Обычный Widget выбирается через свой эффективный реестр.

В Studio проверены 65 реестров Startup; только Website Builder Widget `content-default` содержит переопределение. Его представление делегирует Singlepage `div` (`apps/studio/modules/website-builder/widget/startup/content-default/Component.tsx:24–31`, `singlepage/content-default/Component.tsx:28–36`). В сравнительной Story `main` создаёт тестовая оболочка (`startup/content-default/Component.stories.tsx:30–36`). Production-верификации реального проектного Layout здесь нет.

Генератор поддерживает разделение уровней (`tools/plugins/sps-generator-plugin/src/generators/frontend-component-variant/schema.json:42–57`) и создаёт реестр/типы для выбранного слоя. Шаблон `default`-представления имеет нейтральный `div` (`tools/plugins/sps-generator-plugin/src/coder/root/libs/modules/[module]/models/[model]/frontend/component/templates/default/Component.tsx.template:4–20`). При наследовании обновления Singlepage собственное переопределение Layout останется активным. Проектный Widget с `main` внутри наследуемого обновлённого Layout может получить вложенную область. Действующие Startup-реестры зависимых проектов, их данные и браузерные результаты неизвестны.

### 7. Что уже проверяют тесты

| Набор | Проверяемое поведение и предел |
| --- | --- |
| `libs/modules/host/models/page/frontend/component/src/lib/singlepage/default/Component.spec.tsx:136–252` | Порядок слотов, placeholder, скрытые связи, server/client и standalone Layout. Нет проверки единственной видимой основной области и сценария нескольких Layout. |
| `apps/host/app/[language]/[[...url]]/page.spec.tsx:30–32,77`, `apps/host/app/[language]/layout.spec.tsx:39–46`, `libs/modules/host/models/page/frontend/component/src/lib/singlepage/document/index.spec.tsx:24–31` | Моки самостоятельно содержат `main`. Успешная проверка не подтверждает production Layout. |
| `libs/modules/website-builder/models/widget/frontend/component/src/lib/index.spec.tsx:4–42` | Проверяет пустой результат неизвестного варианта, выбор Startup override, регистрацию прежнего имени в Startup; `main` поставляется моками. |
| `libs/modules/website-builder/models/widget/frontend/component/src/lib/singlepage/navbar-default/ClientComponent.spec.tsx:7–31` | Клавиатурное открытие мобильной навигации и возврат фокуса на кнопку по Escape. Общая основная область документа в этот тест не входит. |
| `tools/testing/authentication/session.mjs:83–89,136–146` | Браузерные сценарии ошибочного подтверждения пароля и отказа во входе ищут сообщение внутри `getByRole("main")`. Наличие основного контейнера у формы входит в ожидания, но отдельной проверки количества областей и вложенных `main` здесь нет. |
| `apps/studio/modules/host/layout/singlepage/website/Component.test.tsx:10–35`, `apps/studio/modules/host/page/singlepage/framework/Component.test.tsx:19–37` | Studio-тест Layout передаёт `main` в children; Framework-тест проверяет наличие `cf-main`. |
| `tools/plugins/sps-generator-plugin/src/generators/frontend-component-variant/generator.spec.ts:123–216,264–279` | Проверяет генерацию одноимённого Startup override и добавленного варианта, включая эффективные публичные типы. |

Поиск не выявил теста полной страницы, проверяющего один доступный `main` вне общих навигации и подвала. Тесты выше прочитаны, в этой сессии не запускались. Репозиторный BDD для Page composition (`README.md:760–774`) использует сохранённые записи и owning SDK. Существующие браузерные сценарии аутентификации и кошельков описаны в `README.md:722–750`.

## Code References

Основные точки исследования для последующего обзора кода:

- `libs/modules/host/models/layout/frontend/component/src/lib/singlepage/default/Component.tsx:60–70` — центральный контейнер, отдельный от двух общих слотов.
- `libs/modules/host/models/page/frontend/component/src/lib/singlepage/default/Component.tsx:21–110` — выбор Layout и повторение связанных Page Widgets.
- `libs/modules/website-builder/models/widget/frontend/component/src/lib/singlepage/content-help-default/Component.tsx:13` — граница справочного представления.
- `libs/modules/website-builder/models/widget/frontend/component/src/lib/singlepage/content-authentication-default/Component.tsx:15` — граница формы аутентификации.
- `libs/modules/website-builder/models/widget/frontend/component/src/lib/singlepage/content-wallet-accounts/Component.tsx:19` — граница представления счетов.
- `libs/modules/rbac/models/widget/frontend/component/src/lib/singlepage/subject-me-profile-settings/ClientComponent.tsx:26–36,75` — условный основной контейнер настроек.
- `libs/modules/host/models/layout/frontend/component/src/lib/variants.ts:1–7` — замена одноимённых вариантом Startup.

## Architecture Documentation

Host отвечает за композицию страницы, разрешение связей, выбор Layout и внешний модуль по сохранённому ID. Layout отвечает за композицию слотов. RBAC владеет сессией, операциями, формами и данными пользователя. Website Builder владеет представлением функциональных виджетов и получает подготовленный JSX в слоте. Связь хранит соответствие конкретных экземпляров и рендерит сохранённый вариант. Эти обязанности закреплены в `libs/modules/host/models/layout/README.md:8–13`, `libs/modules/rbac/models/widget/README.md:98–105` и `.agents/contracts/engineering/frontend-components.md:396–444`.

Порядок модулей (`.agents/contracts/engineering/module-dependencies.md:1–29`) разрешает Host составлять RBAC и Website Builder, а RBAC — передавать формы в Website Builder. Website Builder не может читать Host Page/Layout или зависеть от RBAC ради выбора семантического контейнера. При обсуждении владения `main` нужно учитывать разделение ответственности, одинаковое поведение server/client, JSX-слоты и эффективные реестры. Действующее соглашение определяет роли Page, Layout и Widget, но общей политики владения единственным `main` в этих исходниках нет.

Контракт `.agents/contracts/engineering/downstream-migrations.md:16–38,48–76` требует при будущих изменениях зафиксировать условия применимости к дочерним проектам, действия и проверку проектных переопределений. Их обычная синхронизация и последующая адаптация `adapt-upstream` — самостоятельные операции.

## Historical Context (from thoughts/)

- [Исследование #478](ISSUE-478.md#pagespeed-insights) (`:58–82`) фиксирует PageSpeed/Lighthouse для главной `/ru`: Accessibility 98, H1 присутствует, `main` отсутствует. Центральный Layout выводил `div`, а `content-help-default` уже имел свою основную область. Эти сведения относятся к замерам 12 декабря 2026 года.
- [Тикет #481](../../tickets/singlepagestartup/ISSUE-481.md) и [process #481](../../processes/singlepagestartup/ISSUE-481.md) фиксируют выделение задачи из #478; [triage 18 декабря](2026-12-18-issue-triage.md#481-основная-область-страницы) (`:121–123`) сохраняет задачу отложенной для внедрения.
- [Исследование #478, DiDi Gallery](ISSUE-478.md) (`:274–287`) документирует реальный downstream Startup override каталога ярмарки на другой ревизии. [Triage](2026-12-18-issue-triage.md) (`:133–135`) упоминает M2commerce как дочерний проект с собственной адаптацией MCP. Это подтверждает существование проектных переопределений; сведений о текущем `main` этих установок нет.

## Related Research

- [Расширенный аудит структуры frontend-компонентов #481](ISSUE-481-frontend-audit.md), [полный перечень вариантов и отклонений](ISSUE-481-frontend-audit.tsv), [позиции межсущностных SDK frontend](ISSUE-481-frontend-sdk-imports.tsv), [полный перечень межсущностных SDK](ISSUE-481-cross-entity-sdk-imports.tsv) — текущая ревизия, дополнительная область задачи. Итог включает все 185 пакетов моделей и связей, 2 097 локально зарегистрированных директорий вариантов, 13 Widget-пакетов и 457 Studio-вариантов. 299 `Component.tsx` содержат клиентскую директиву и 315 передают полный props в клиентский view. Дополнительно проверены readers, реестры, генератор и Code Review. Порядок файлов уже закреплён в действующем контракте; требуется согласовать существующие реализации и генератор, а также закрепить семантику `main`/`section` в контракте и ревью. Выявлены неправильная привязка Social Widget к Blog SDK и расходящиеся client/server ветви `OrdersToProducts/amount`. Перечень в дополнительном документе определяет объём последующего плана. После уточнения владельца требования имён SDK применяются только к другой модели/связи. Собственные aliases `api`, `clientApi`, `serverApi` сохраняются. Уточнённая очередь — 178 межсущностных позиций, из них 87 frontend и 91 backend/другие callers.
- [ISSUE-478.md](ISSUE-478.md) — первоначальное наблюдение о главной, отдельно описанная потоковая выдача HTML и клиентская гидрация.
- [ISSUE-478-frontend-audit.md](ISSUE-478-frontend-audit.md) — реестры, шаблоны и наследование frontend-компонентов.
- [2026-12-18-issue-triage.md](2026-12-18-issue-triage.md) — состав отложенных задач и условие возврата к #481.

## Open Questions

1. Композиция обычной Page — центральный слот Host Layout создаёт один `<main>` вокруг всех Page Widgets, верхний и нижний общие слоты располагаются рядом с ним. Вложенные Widget используют теги по смыслу (`div`, `section`, `article`, `form` и другие). У одной Page могут быть несколько Layout, например дополнительная верхняя панель. Владелец подтвердил сохранение этой возможности и ответственности администратора за единственную основную область в такой пользовательской композиции. Сохранённые связи и их диспетчеризация сохраняются; дополнительные Layout могут использовать собственную разметку без `main`. Самостоятельные документы создают свою основную область. [Правило W3C WAI для main landmark](https://www.w3.org/WAI/ARIA/apg/patterns/landmarks/examples/main/), [справочник элементов HTML](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements).
2. Какие сохранённые имена реально используют действующие экраны кабинета, общая справка при её наличии и дочерние проекты? Продуктовые маршруты AI Chat исключены из целевой проверки #481 вследствие прекращения развития продукта. Их очистка требует отдельного определения объёма с учётом использования общих компонентов другими страницами.
3. Какие проектные Startup Layout, Widgets и Host adapters создают `main`, `role="main"`, пользовательские skip links или иные контейнеры? Какие из них наследуют базовый Layout, а какие заменяют его?
4. Какое поведение требуется во время ожидания SDK, ошибки, гостевого доступа к закрытому кабинету и перенаправления? У части экранов сейчас `main` появляется только после загрузки. Локализованный 404 и Admin V2 имеют свои точки входа.
5. Необходимы браузерные проверки главной `/ru` и `/en`, действующей общей справки при её наличии, настроек аккаунта до и после входа, кошельков, страниц аутентификации и реального Startup override. После завершения стриминга и гидрации проверить DOM (один видимый `main`, отсутствие вложенности, общая навигация и подвал снаружи), accessibility tree и клавиатуру (порядок Tab, переход к содержимому, фокус после навигации). Повторить Lighthouse на этих маршрутах с подходящей сессией. Текущие тесты с мокированным `main` этих результатов не устанавливают.
6. Если будущее решение изменит разметку представлений, требуется сверка Studio-проекций и условий применимости к downstream-вариантам, включая сохранённые имена и инструкции адаптации.

## Research Review Checkpoint

Локальный документ исследования и расширенный frontend-аудит готовы. Владелец разрешил опубликовать результат и пройти штатный core-workflow. Подтверждение фактического статуса доски и публикации ведётся в [process log](../../processes/singlepagestartup/ISSUE-481.md). План составляется после проверки расширенного исследования и перехода в `Ready for Plan`.
