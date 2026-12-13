---
issue_number: 478
issue_title: "Готовность SPS к работе с агентами и скорость загрузки дочерних сайтов"
repository: singlepagestartup
created_at: 2026-12-11T23:25:35Z
last_updated: 2026-12-12T23:51:00Z
status: active
current_phase: implement
---

# Process Log: ISSUE-478 - Готовность SPS к работе с агентами и скорость загрузки дочерних сайтов

## Purpose

Фиксировать результаты проверки сайта, решения по наследованию и условия перехода между этапами.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: in_progress
- Current phase: implement
- Next step: после решения владельца о готовности #486 к ревью повторить submit_pr_for_code_review.sh для открытого PR без отметки Draft.

## Phase Notes

### Create

- Summary: Согласованы публикация задачи, приоритет high, размер large и тип research.
- Outputs: [GitHub #478](https://github.com/singlepagestartup/singlepagestartup/issues/478), `thoughts/shared/tickets/singlepagestartup/ISSUE-478.md`.
- Notes: В рабочем каталоге уже были изменения зависимостей, Studio и LLM. Они вне задачи.

### Research

- Summary: Сверены исходный скан, два повтора, оба профиля PageSpeed, публичные HTTP-ответы, код и результаты #380 и #442.
- Outputs: `thoughts/shared/research/singlepagestartup/ISSUE-478.md`, [сводка в GitHub](https://github.com/singlepagestartup/singlepagestartup/issues/478#issuecomment-7638759595).
- Notes: По вопросам владельца три агента GPT-6.2 Sol high повторно проверили связи блоков, данные текущего пользователя и File Storage. Проверены HTML, DOM, размеры WebP и 117 тестов. [Дополнение в GitHub](https://github.com/singlepagestartup/singlepagestartup/issues/478#issuecomment-7639720868). Статус Research in Review подтверждён.

### Plan

- Summary: Владелец выбрал отложенную загрузку панели и редактора, sitemap и MCP, поручил выполнить эти этапы сразу. Подготовку файлов оставил редакторам, Markdown отложил.
- Outputs: `thoughts/shared/plans/singlepagestartup/ISSUE-478.md`, [сводка](https://github.com/singlepagestartup/singlepagestartup/issues/478#issuecomment-7639967949).
- Notes: Не менять используемые компоненты продукта, права, приватные данные и исходные изображения.

### Implement

- Summary: Реализованы отложенная загрузка панели и редактора, объединение параллельных запросов карты сайта и настраиваемое обнаружение MCP.
- Outputs: `thoughts/shared/handoffs/singlepagestartup/ISSUE-478-progress.md`. В плане сохранены результаты локальной проверки, в задачах #479–485 выделены последующие работы.
- Notes: [Черновик PR #486](https://github.com/singlepagestartup/singlepagestartup/pull/486) содержит реализацию c991470562. Владелец выбрал черновик без слияния и выпуска. Скрипт submit_pr_for_code_review.sh отклонил перевод черновика в Code Review. Повторная проверка подтвердила In Dev.

### Продолжение после 0.0.340

Владелец разрешил выпуск из ветки черновика #486. После 0.0.340 вернул в #478 работу над первым экраном, закрыл отдельную задачу #479 и поручил повторить внешние проверки после следующего выпуска. Данные для главной SPS обновлены через SDK с выборочным dump. Редактор чата загружается при открытии диалога. Host объявляет ещё и каталог RFC 9727, поскольку проверка Link не засчитывала ссылку только на AI Catalog.

### Продолжение после 0.0.341

В [отчёте о выпуске](https://github.com/singlepagestartup/singlepagestartup/issues/478#issuecomment-7653824104) зафиксированы шесть замеров PageSpeed и рост Is It Agent Ready до 58. Владелец попросил автоматизировать объявление MCP в DNS при развёртывании через Cloudflare. Меняется только deployer. Отложенная загрузка всех клиентских компонентов, новые поля Page, Markdown и предпочтения по обучению остаются предметом обсуждения.

### Проверка архитектуры компонентов

Владелец попросил сверить `priority-image` с общим шаблоном, найти похожие нарушения и измерить эффект массовой отложенной загрузки для первого визита из поиска. В [аудите](../../research/singlepagestartup/ISSUE-478-frontend-audit.md) разделены дефекты регистрации, расхождения типов и допустимые специализированные чтения. В [исследовании](../../research/singlepagestartup/ISSUE-478.md) описаны единое правило гостевой публикации и настройка robots.txt через Admin V2. Применённые изменения кода ограничены связью Widget с File.

### Исправления после аудита

На этапе 7 владелец поручил исправить генератор и найденные дефекты, измерить стоимость необязательных пакетов и отложить загрузку тяжёлых компонентов. Решение по robots.txt распространяется на все установки. Разрешение на обучение задаёт Singlepage, изменения конкретной установки задаёт Startup. Предложение отдельной модели с одной записью снято. Ручные документы через текстовый вариант Page остаются идеей для будущей задачи.

В [плане](../../plans/singlepagestartup/ISSUE-478.md) зафиксированы проверка Host, 1 532 пройденных теста из 1 540, прежние ошибки в RBAC и реестрах и пять нарушений серверных зависимостей. Источник отказа при открытии Ethereum устранён без изменения прав. Два открытия в браузере прошли без ошибок. Этап 7 проверен локально, миграций данных, публикации или изменений DNS не было.

### Проверка DNS после 0.0.342

После [выпуска 0.0.342](https://github.com/singlepagestartup/singlepagestartup/releases/tag/0.0.342) Ansible создал SVCB в Cloudflare. Второй запуск прошёл без изменений. Подпись DNSSEC включена отдельно по согласованию с владельцем. Отпечаток KSK совпал с DS от Cloudflare. Для завершения проверки нужна публикация DS через Beget. Обновлённый [отчёт](../../research/singlepagestartup/ISSUE-478.md#проверка-после-00342) содержит примеры данных и фактического отображения на DiDi Gallery, а также предложение по серверной выдаче Markdown. Код приложения не менялся.

### Публичное чтение и поиск после 0.0.342

Владелец согласовал рекурсивный обход связей, `hidden`, поиск, Agent Skills и WebMCP только для чтения. Разница с порядком JSX допустима. Скрытие записи и продажа товара имеют разный смысл. Скрытый товар уходит из карты сайта, а проданный может оставаться в архиве по прежнему адресу. Способы входа и права Subject сохранены.

Первый локальный обход собрал содержимое 26 из 104 русских URL, прошедших фильтр карты сайта. Страницы модулей читают статью через связь Blog Widget с Article. У них нет параметра статьи в адресе. Для таких страниц требуется отдельное ребро в обходе и проверка доступа гостя к конкретной статье. В карточках услуг через RBAC цена и доступность зависят от магазина и предложения. Выгружать все поля товара по совпадению `slug` нельзя.

### После 0.0.343

Проверка на production выявила неполное покрытие Markdown. Владелец поручил перенести варианты в реестры их моделей и связей, обеспечить наследование в Startup и устранить ограничение поиска. Долгосрочную оптимизацию клиентского JavaScript выделили в [#488](https://github.com/singlepagestartup/singlepagestartup/issues/488). Для двух находок CodeQL в [#486](https://github.com/singlepagestartup/singlepagestartup/pull/486) отправлен отдельный коммит 1760cb71d5.

На подключённой базе разработки Host отдал Markdown для 172 из 208 адресов. В индексе PostgreSQL после перезапуска API остались ровно эти 172 адреса. Повторный запуск генератора не изменил реестры. Проверки монтирования, гостевого чтения, типов и сборка Host прошли. Пять прежних нарушений зависимостей перечислены в плане. [Состав выборки и ограничения](../../research/singlepagestartup/ISSUE-478.md#проверка-реестров-и-поиска-после-00343).

## Incident Log

<!-- incident-count: 15 -->

### Incident 1 — В дампе и на сайте различаются идентификаторы

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: ID Widget, связи и File из дампа отсутствуют в разметке опубликованного первого экрана.
- **Root Cause**: Дамп и опубликованные записи хранят разные идентификаторы. История их создания неизвестна.
- **Fix**: Проверены вариант, якорь, путь и SHA-256 опубликованного PNG.
- **Preventive Action**: Читать связи конкретной установки через SDK и подтверждать соответствие по содержимому.
- **References**: `ISSUE-478.md`, раздел PageSpeed Insights.

### Incident 2 — Наличие текста в первом ответе не подтверждает полноту страницы

- **Phase**: Research
- **Occurrences**: 2
- **Symptom**: Первичная проверка Hero пропустила временно скрытые фрагменты с заголовками и ссылками.
- **Root Cause**: Проверялось наличие текста без сопоставления с итоговым порядком и слотами.
- **Fix**: Сопоставлены исходный ответ, DOM в браузере, связи и группировка в конкретных вариантах. На DiDi Gallery временные контейнеры React содержали 30 карточек страницы каталога и 104 работы на странице ярмарки. В браузере подтвердилось то же число ссылок после завершения загрузки.
- **Preventive Action**: Проверять вложенность, подмену содержимого слота и момент появления данных.
- **References**: `ISSUE-478.md`, разделы о связях и HTML.

### Incident 3 — Неполная команда запуска Jest

- **Phase**: Research
- **Occurrences**: 2
- **Symptom**: Три набора Ecommerce и при повторной проверке два набора Website Builder остановились на импорте path-to-regexp.
- **Root Cause**: При прямом запуске Jest пропущен флаг Node из Nx.
- **Fix**: Повторный запуск с --experimental-vm-modules на Node 24.15.0 прошёл для 11 наборов Ecommerce и 14 наборов Website Builder.
- **Preventive Action**: Для выборочных тестов сверять вызов с целью jest:test.
- **References**: `nx.json:79`.

### Incident 4 — Системный Bun не запускает API

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Сервер остановился при импорте undici.
- **Root Cause**: Bun 1.3.6 не предоставляет нужную функцию markAsUncloneable.
- **Fix**: API запущен через установленный в проекте Bun 1.4.4.
- **Preventive Action**: Запускать сервер через локальную зависимость проекта.
- **References**: apps/api/server.ts, #414.

### Incident 5 — Тест товарной формы прочитал поле до загрузки редактора

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Тест не нашёл поле Description, React сообщил об асинхронном рендере за пределами act.
- **Root Cause**: После разделения импортов редактор монтируется асинхронно.
- **Fix**: Тесты ждут появления редактора перед вводом. Все 29 проверок товарных форм прошли.
- **Preventive Action**: В тестах с настоящим редактором дождаться доступного элемента и проверить сохранённые значения.
- **References**: ProductForm.spec.tsx и ClientComponent.spec.tsx в RBAC store/products.

### Incident 6 — После подготовки окружения Host не выдавал каталог MCP

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: На порту 4000 API отвечал 403. На порту 3000 Host возвращал 404 даже с локальным HTTP-адресом MCP.
- **Root Cause**: Генератор Host запускался раньше MCP и пропускал HOST_PUBLIC_MCP_URL. Проверка адресов допускала только HTTPS. Предыдущий тест использовал заданные вручную HTTPS-адреса.
- **Fix**: Генератор Host читает адрес после подготовки MCP. Для локальной разработки разрешён HTTP на loopback. Права API и MCP сохранены.
- **Preventive Action**: Проверять чистую генерацию и повторный запуск, затем читать каталог и карточку без авторизации на порту Host.
- **References**: `create_env.sh`, `apps/host/create_env.sh`, `tools/dev/create-env.test.ts`, `libs/shared/utils/src/lib/routes/mcp-discovery.ts`.

### Incident 7 — Карточка и OAuth сообщали разные имена MCP

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: После переноса карточки в MCP тестовый сервер выдал в ней имя `demo-store`, а в OAuth оставалось `SinglePageStartup MCP`.
- **Root Cause**: В метаданных защищённого ресурса имя задавалось отдельно.
- **Fix**: Карточка, инициализация и OAuth читают одну настройку сервера. Повторный запуск подтвердил имя `demo-store` в обоих документах.
- **Preventive Action**: Проверять имена при подключении и обнаружении на экземпляре с переопределёнными настройками.
- **References**: `apps/mcp/lib/server-info.ts`, `apps/mcp/lib/oauth.spec.ts`, `apps/mcp/lib/server-card.spec.ts`.

### Incident 8 — Профиль preview в Ansible

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: В GitHub Actions для preview могут быть выбраны правильные параметры приложения и пустое имя окружения в скрипте MCP.
- **Root Cause**: Ansible workflow выбирает значения по `BRANCH_NAME`, а при запуске скрипта не передаёт вычисленные аргументы. Имя окружения для локального запуска обычно приходит во втором аргументе.
- **Fix**: При пустом `ENVIRONMENT_TYPE` playbook берёт профиль из имени ветки. В тесте `ansible-up-preview` изменил только запись preview. Без `PROJECT_NAME` playbook пропускает запись в DNS.
- **Preventive Action**: При определении владельца DNS-записи учитывать профиль ветки и проверять, что preview и production не изменяют записи друг друга.
- **References**: `.github/workflows/ansible.yml`, `tools/deployer/cloudflare/mcp_dns_aid.yaml`, `tools/deployer/cloudflare/mcp_dns_aid.test.mjs`.

### Incident 9 — Вариант связи повторно вызывает собственный реестр

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Вход `priority-image` только экспортировал представление. Оно вызывало публичный компонент с ключом `default`, поэтому Startup мог поменять поведение сразу двух ключей через один вариант.
- **Root Cause**: Для общей разметки использовалась точка выбора варианта. Корневой тип при этом объединял оба контракта для переопределённого ключа.
- **Fix**: Общий reader подключён в каждом входе. Приоритетный вариант использует представление напрямую. Публичный тип исключает заменённые ключи из базового контракта.
- **Preventive Action**: При проверке нового варианта отдельно сравнить вход, чтение, представление и выбор ключей Startup. Проверить готовую запись, клиентский и серверный сценарии загрузки.
- **References**: `libs/modules/website-builder/relations/widgets-to-file-storage-module-files/frontend/component/src/lib/singlepage/priority-image/Component.spec.tsx`.

### Incident 10 — Серверный SDK попал в клиентскую компиляцию

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Первая production-сборка Host остановилась на `server-only` при подключении Broadcast Channel `find-by-id`.
- **Root Cause**: Реестр доступен из клиентского дерева панели. В локальном файле `server.tsx` не была обозначена серверная граница.
- **Fix**: В адаптер Channel и оба шаблона добавлена директива `use server`. Общий серверный reader сохранил защиту `server-only`. Следующая сборка Host прошла.
- **Preventive Action**: При изменении чтения проверять оба шаблона и реальную сборку приложения с серверным и клиентским входами.
- **References**: `libs/modules/broadcast/models/channel/frontend/component/src/lib/singlepage/find-by-id/server.tsx`.

### Incident 11 — Проверка связей до подключения кошелька

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: В браузере при выборе Ethereum появился Connect Wallet, а в консоли гостя — отказ GET `/api/rbac/subjects-to-identities`.
- **Root Cause**: Для чтения было достаточно идентификатора сессии даже без подключённого аккаунта. Результат нужен только для проверки входа с подключённым кошельком.
- **Fix**: Проверять статус подключения и адрес перед запросом. При отказе показать ошибку, при смене аккаунта или отключении игнорировать устаревшие ответы. Права остаются прежними.
- **Preventive Action**: При проверке отложенного интерфейса открыть его в браузере без подключения. В тестах отдельно проверить отказ в доступе, смену аккаунта и ответ после отключения.
- **References**: `libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/authentication/ethereum-virtual-machine-default/ClientComponent.spec.tsx`.

### Incident 12 — Ответ 500 при проверке обязательного размещения

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Страница со связью, обязательной для показа виджета, возвращала 500.
- **Root Cause**: Локальная переменная с именем `refs` перекрывала список ссылок во внешней области видимости.
- **Fix**: Разделили переменные для размещений и ссылок. Проверили виджет с дочерней записью и без неё, повторили обход адресов.
- **Preventive Action**: Проверять видимость родительского узла при отсутствии, скрытии и доступности дочерней записи.
- **References**: `libs/modules/host/models/page/backend/app/api/src/lib/service/singlepage/content/index.ts`.

### Incident 13 — Типы результата поиска и позиции обхода

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: TypeScript не мог экспортировать тип позиции обхода. Тип результата запроса не удовлетворял ограничению Drizzle.
- **Root Cause**: Публичный метод ссылался на неэкспортируемый интерфейс. У типа SQL-результата не было строкового индекса.
- **Fix**: Экспортировали `IPageSearchCursor` и уточнили `ISearchCandidates` по контракту Drizzle.
- **Preventive Action**: Проверять типы API и Host. Тест на реальной базе проверяет значения столбцов, но пропускает ошибку генерации деклараций.
- **References**: `libs/modules/host/models/page/backend/repository/database/src/lib/schema.ts`, `libs/modules/host/models/page/backend/app/api/src/lib/repository/search.ts`.

### Incident 14 — Список авторов и гостевые права

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Обход не получал доступного по прямой ссылке автора при закрытом чтении списка профилей.
- **Root Cause**: Для поиска требовался публичный список авторов, а общее чтение профилей имеет другие правила доступа.
- **Fix**: Social предоставляет для обхода тот же набор публичных полей автора, что и для гостевого интерфейса. Права чтения профилей не менялись.
- **Preventive Action**: Сопоставлять список адресов, прямые ответы и поисковый индекс при тех же правах гостя.
- **References**: `libs/modules/social/models/profile/backend/app/api/src/lib/service/singlepage/authors.ts`.

### Incident 15 — Локальный Host отклонял обновление кеша

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: API получил 401 при запросе обновления кеша Host.
- **Root Cause**: На запуске собранного Host отсутствовала переменная `HOST_SERVICE_REVALIDATION_SECRET`.
- **Fix**: Передали процессу Host значение из локального окружения API и перезапустили сервер.
- **Preventive Action**: Проверять секрет обновления кеша при отдельном запуске Host, даже когда чтение без авторизации проходит.
- **References**: `apps/host/app/api/revalidate/route.ts`, `apps/host/create_env.sh`.

## Reusable Learnings

- Сопоставлять исходный адрес, конечную локаль и домен каждой проверки.
