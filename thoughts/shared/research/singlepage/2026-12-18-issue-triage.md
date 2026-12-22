# Открытые задачи SinglePageStartup на 18 декабря 2026 года

В начале проверки было 30 открытых задач. Закрыто 9, осталось 21. Все девять закрытых задач получили статус `Done` в GitHub Project. У ранее закрытой [#407](https://github.com/singlepagestartup/singlepagestartup/issues/407) исправлен только статус на доске.

Три субагента на `gpt-6.2-sol` с уровнем рассуждения `xhigh` проверили по десять задач на [`main` · `1d35c45db0`](https://github.com/singlepagestartup/singlepagestartup/commit/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14). Для каждой задачи учтены её описание, обсуждение, код и доступные результаты проверок. Приоритеты ниже — рекомендации. Этапы работ по открытым задачам на доске сохранены.

| Решение                                                                                          | Задач |
| ------------------------------------------------------------------------------------------------ | ----: |
| Исправление уже внедрено, закрыто как `completed`                                                |     2 |
| Работа в исходной формулировке больше не нужна или пока не обоснована, закрыто как `not_planned` |     7 |
| Проверить или исправить в первую очередь                                                         |     6 |
| Запланировать следующим этапом                                                                   |     7 |
| Оставить до указанного условия                                                                   |     8 |

## Исправления уже внедрены

### [#372](https://github.com/singlepagestartup/singlepagestartup/issues/372) Кэш Knowledge и File Storage

После [`9910ecffc7`](https://github.com/singlepagestartup/singlepagestartup/commit/9910ecffc7) PostgreSQL фиксирует изменения в той же транзакции, что и запись данных. [Список файлов](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/file-storage/models/file/backend/app/api/src/lib/controller/singlepage/metadata/index.ts#L15) теперь отвечает с `private, no-store`. Прошли проверки обновления и удаления общего файла, повторного GET и синхронизации второй подписки при переподключении. Подробности ниже.

### [#373](https://github.com/singlepagestartup/singlepagestartup/issues/373) Обработчики процессов Nx

В [`682f1c222a`](https://github.com/singlepagestartup/singlepagestartup/commit/682f1c222a) проект перешёл на Nx 24.0.6. Два запуска серии из 13 команд подтвердили, что после завершения, ошибки и остановки по сигналу число обработчиков возвращается к исходному. Если предупреждение вернётся в миграциях, приложить к задаче время и журнал запуска.

## Закрыты без дальнейшей реализации

### [#115](https://github.com/singlepagestartup/singlepagestartup/issues/115) Оценка React Compiler

В [Host](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/apps/host/next.config.js#L24) компилятор выключен. Для первого экрана уже есть отдельная задача о загрузке JavaScript. К эксперименту с компилятором стоит вернуться, когда профиль чата, кабинета или таблицы покажет дорогие повторные рендеры.

### [#117](https://github.com/singlepagestartup/singlepagestartup/issues/117) Модели для внешних чатов

В Telegram работают [Thread и Action](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/agent/README.md#L51). Сценариями CRM управляет [RBAC Execution](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/rbac/models/execution/README.md#L29). Отдельной модели `agent.pipeline` нет. Её стоит обсуждать, если появится сценарий, который нельзя выразить существующими средствами.

### [#226](https://github.com/singlepagestartup/singlepagestartup/issues/226) Удаление устаревших документов Studio

Оба файла и их записи в индексах удалены в [`160ba86315`](https://github.com/singlepagestartup/singlepagestartup/commit/160ba86315). Проверки Workspace прошли для Singlepage и Startup. Одна из старых команд проверки в `main` отсутствует. Подтверждения перехода всех дочерних проектов нет. Если у отдельного проекта остались старые ссылки, проверить их там.

### [#281](https://github.com/singlepagestartup/singlepagestartup/issues/281) Внутренние HTTP-запросы OAuth

После [#280](https://github.com/singlepagestartup/singlepagestartup/issues/280) работа с аккаунтами Google и связями Identity перешла в сервисы. Вызовы Action и Subject через HTTP остались в [start](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/oauth/start.ts#L108), [callback](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/oauth/callback.ts#L204) и [exchange](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/oauth/exchange.ts#L90). В материалах проекта нет замеров, связывающих их с задержкой входа. Вернуться при такой задержке или изменении OAuth.

### [#297](https://github.com/singlepagestartup/singlepagestartup/issues/297) Сравнение двух способов проверки публичных запросов

Отдельные правила для публичного чтения уже убрали. Переход на Permissions закреплён в [`d0e8c8accc`](https://github.com/singlepagestartup/singlepagestartup/commit/d0e8c8accc) и [тестах маршрутов](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/middlewares/src/lib/is-authorized/routes/index.spec.ts#L117). Сравнение из задачи потеряло смысл. Ноябрьские замеры касались вызова авторизации через HTTP и напрямую. Повод для новой проверки — замедление гостевых страниц.

### [#359](https://github.com/singlepagestartup/singlepagestartup/issues/359) Подтверждение офлайн-платежа одной кнопкой

[Ручное подтверждение](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/rbac/models/subject/README.md#L925) работает через Invoice и Payment Intent. В [проверке](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/thoughts/shared/handoffs/singlepagestartup/ISSUE-357-progress.md#L36) по задаче [#357](https://github.com/singlepagestartup/singlepagestartup/issues/357) прошли оба случая, с платёжными записями и без них. Отдельной кнопки нет. Вернуть задачу при регулярных офлайн-платежах или ошибках ручного ввода.

### [#390](https://github.com/singlepagestartup/singlepagestartup/issues/390) Настраиваемые условия доступа в RBAC

В [`c572256451`](https://github.com/singlepagestartup/singlepagestartup/commit/c572256451) удалили неиспользуемое поле `condition`. [Правила RBAC](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/rbac/README.md#L32) позволяют назначить доступ к конкретной записи по UUID. Владение и участие проверяет модуль ресурса. К проектированию условий в JSON стоит вернуться с примером права, которое администратор должен менять без участия разработчика.

## Первая очередь

### [#524](https://github.com/singlepagestartup/singlepagestartup/issues/524) Перенос refresh-токена

[Клиент](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/rbac/models/subject/sdk/client/src/lib/singlepage/authentication/persist-authentication-tokens.ts#L39) по-прежнему пишет refresh-токен в `localStorage`. Подготовить переход с сохранением действующих сессий. Изменения входа в [#280](https://github.com/singlepagestartup/singlepagestartup/issues/280) этого не сделали.

### [#299](https://github.com/singlepagestartup/singlepagestartup/issues/299) Клиентский и серверный SDK

После подключения кошелька [WalletAuthentication](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/authentication/ethereum-virtual-machine-default/WalletAuthentication.tsx#L122) вызывает серверный SDK в браузере. Тест подменяет SDK и пропускает выбор адреса API. Проверить подключённый кошелёк на production-сборке с разными адресами API и исправить вызов. Фактический адрес запроса в браузере здесь не проверяли.

### [#240](https://github.com/singlepagestartup/singlepagestartup/issues/240) Запуск тестов

Команда `npm run test:file -- apps/mcp/actions.spec.ts --listTests` завершается с кодом 1. Nx не находит `jest:test` у `@sps/source`. В [наборе тестов](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/package.json#L30) пропущены MCP и часть библиотек. В [сценариях](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/tools/testing/test-scenario-issue.sh#L148) нужно перенести проверку настроек до запуска API и ограничить время работы Jest.

### [#387](https://github.com/singlepagestartup/singlepagestartup/issues/387) Первый вход администратора

В [Getting Started](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/GETTING_STARTED.md#L45) и [README](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/README.md#L595) пропущено создание администратора. После [#280](https://github.com/singlepagestartup/singlepagestartup/issues/280) нужны почтовый ящик, SES и запущенный Host. Согласовать инструкции с [описанием API](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/apps/api/README.md#L151) и проверить вход после чистой установки.

### [#336](https://github.com/singlepagestartup/singlepagestartup/issues/336) Закрытая проверка checkout

Сопутствующие изменения вошли в [#335](https://github.com/singlepagestartup/singlepagestartup/issues/335) и [#213](https://github.com/singlepagestartup/singlepagestartup/issues/213). Перед закрытием нужно сверить полное покрытие по внутренним материалам. Данные под эмбарго здесь опущены.

### [#337](https://github.com/singlepagestartup/singlepagestartup/issues/337) Закрытая проверка исходящих запросов

Общая проверка и связанные тесты появились в [#335](https://github.com/singlepagestartup/singlepagestartup/issues/335). Подтверждения, что охвачены все оставшиеся случаи, нет. Сверить их по внутренним материалам.

## Следующий этап

### [#295](https://github.com/singlepagestartup/singlepagestartup/issues/295) Единая проверка секрета оператора

Один из четырёх исходных маршрутов удалён. В трёх местах осталось прямое сравнение. Перевести их на [общую функцию](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/shared/backend/utils/src/lib/rbac-secret/index.ts#L42) и проверить поведение при пустой конфигурации. Это профилактическая правка.

### [#364](https://github.com/singlepagestartup/singlepagestartup/issues/364) Контроллер Blog Article

[Контроллер](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/blog/models/article/backend/app/api/src/lib/controller/index.ts) объявлен прямо в `index.ts`. Для переопределения в дочернем проекте нужны слои Singlepage и Startup. В [#365](https://github.com/singlepagestartup/singlepagestartup/issues/365) этот контроллер прямо исключён из объёма работ.

### [#365](https://github.com/singlepagestartup/singlepagestartup/issues/365) Наследование контроллеров

После [`6e8bf49992`](https://github.com/singlepagestartup/singlepagestartup/commit/6e8bf49992) у всех 212 сервисов есть оба слоя. У 52 из 212 контроллеров слоёв ещё нет. В десяти случаях класс объявлен в `controller/index.ts`, в 42 случаях в `controller.ts`. В общий подсчёт входит Blog Article из [#364](https://github.com/singlepagestartup/singlepagestartup/issues/364). Начать с CRM Step и Knowledge Chunk/Source, затем проверить подключение переопределений через DI.

### [#366](https://github.com/singlepagestartup/singlepagestartup/issues/366) Форма Social Profile

В [Admin V2](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/social/models/profile/frontend/component/src/lib/singlepage/admin-v2/form/ClientComponent.tsx#L73) связи подписаны. В [старой форме](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/social/models/profile/frontend/component/src/lib/singlepage/admin/form/ClientComponent.tsx#L169) их перенесли вниз, но заголовки отсутствуют. Проверить подписи и пустую таблицу навыков в обоих интерфейсах.

### [#507](https://github.com/singlepagestartup/singlepagestartup/issues/507) Файл IndexNow

[Прокси Host](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/apps/host/proxy.ts#L116) может перенаправить запрос ключа на адрес с языковым префиксом. Для Ahrefs нужен прямой ответ по `/<ключ>.txt`. Проверить первый деплой и смену ключа.

### [#363](https://github.com/singlepagestartup/singlepagestartup/issues/363) Повторное использование сборок

В M2commerce сборка уже падала из-за нехватки места. [Dockerfile](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/Dockerfile#L38) копирует исходники до `npm ci`, а [workflow сборки](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/.github/workflows/docker-image.yml#L182) не сохраняет внешний кэш BuildKit. Начать с подготовки runner и кэша зависимостей, затем проверить выбор сервисов.

### [#267](https://github.com/singlepagestartup/singlepagestartup/issues/267) Описания PR разных репозиториев

[Инструкция](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/.agents/workflows/engineering/utilities/describe_pr.md#L30) сохраняет описания в общем каталоге по номеру PR. При совпадении номеров в двух проектах пути совпадут. Найден 81 файл. Сначала изменить путь записи, затем перенести описания и обновить ссылки.

## Вернуться при указанном условии

### [#216](https://github.com/singlepagestartup/singlepagestartup/issues/216) Удаление восстановления естественных ключей

После [`6650d33f93`](https://github.com/singlepagestartup/singlepagestartup/commit/6650d33f93) миграции снова выполняются до запуска API. [Восстановление записей](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/migrate.sh#L18) продолжает работать. Перед удалением проверить во всех поддерживаемых БД отсутствие дубликатов и наличие уникальных индексов.

### [#386](https://github.com/singlepagestartup/singlepagestartup/issues/386) Удаление переходных проверок

В API, MCP и Telegram ещё действуют переходные проверки. Дождаться подтверждения обновления всех проектов и ротации старых значений. Сохранить [проверку отсутствующих и слабых секретов](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/shared/utils/src/lib/secret-strength/index.ts#L19).

### [#481](https://github.com/singlepagestartup/singlepagestartup/issues/481) Основная область страницы

В [Layout](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/host/models/layout/frontend/component/src/lib/singlepage/default/Component.tsx#L60) стоит `div`, у отдельных виджетов уже есть `main`. Задача отложена по итогам [#478](https://github.com/singlepagestartup/singlepagestartup/issues/478). При работе над доступностью проверить, что на каждом экране остаётся одна основная область.

### [#488](https://github.com/singlepagestartup/singlepagestartup/issues/488) JavaScript первого экрана

На версии 0.0.343 медиана Performance была 73 на мобильных и 84,5 на компьютерах. [Реестр виджетов](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/website-builder/models/widget/frontend/component/src/lib/singlepage/variants.ts) всё ещё импортирует публичные и административные варианты. [Владелец отложил оптимизацию](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/thoughts/shared/plans/singlepagestartup/ISSUE-478.md#L197). Перед изменениями повторить замеры на текущей версии.

### [#504](https://github.com/singlepagestartup/singlepagestartup/issues/504) Подтверждение поисковых кабинетов

[Исследование](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/thoughts/shared/research/singlepagestartup/ISSUE-504.md) готово. [Сценарий Cloudflare](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/tools/deployer/cloudflare/dns_records.yaml#L44) пока настраивает A-записи. Добавить TXT и CNAME при автоматизации SEO для новых проектов.

### [#367](https://github.com/singlepagestartup/singlepagestartup/issues/367) Расширение MCP в Startup

В [фабрике](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/apps/mcp/actions.ts#L10) регистрации перечислены вручную. В M2commerce уже пришлось менять общий файл для подключения календаря. Вернуться при следующей адаптации MCP в дочернем проекте.

### [#385](https://github.com/singlepagestartup/singlepagestartup/issues/385) Журнал ошибок в админке

Сейчас оператор находит событие по `requestId` [через SSH](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/tools/deployer/README.md#L647). Экран для администратора нужен при работе без SSH. До реализации определить, как связывать событие с проектом и изолировать данные разных проектов.

### [#196](https://github.com/singlepagestartup/singlepagestartup/issues/196) Правка компонентов на опубликованной странице

Панель администратора есть, универсального редактора поверх страницы нет. [Исследование завершено, план ждёт согласования](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/thoughts/shared/processes/singlepagestartup/ISSUE-196.md#L19). Вернуться, если редакторам часто приходится переходить со страницы в админку ради одной правки.

## Что проверили и где остаётся неопределённость

- **Knowledge и File Storage.** На подключённой базе разработки прошли `@sps/providers-db:consistency-check` и четыре теста из [набора Knowledge](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/knowledge/backend/app/api/src/lib/composition.integration.spec.ts#L464). Проверены прогретый HTTP-кэш Source, добавление связи, регистрация изменения File при отказе привязки и изменение общего файла с последующим удалением. Временный пятый тест вызвал маршрут списка File через Hono. Данные повторно читались после создания, изменения и удаления файла, в том числе с запросом `no-store`. Второй экземпляр Consistency получил `resync` при переподключении. Проверка использовала имитацию сокета. Доставку между двумя живыми браузерами в production не проверяли. После тестов записей созданных файлов и источников не осталось.
- **Статический анализ SQL.** `audit-consistency-reads.mjs` завершился с кодом 1 и вывел 145 замечаний. В Knowledge совпадений нет. Из трёх отмеченных мест в [репозитории File](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/file-storage/models/file/backend/app/api/src/lib/repository.ts#L41) одно уже вызывает `trackRead`, два других проверяют внешние ключи и наличие ссылок. Для остальных замечаний нужен отдельный разбор. Число выявленных сбоев по этому выводу определить нельзя.
- **Nx.** Для обычного и дочернего исполнителя проверены 13 последовательных команд, остановка при коде 17 и обработка `SIGINT` и `SIGTERM`. Счётчики обработчиков до и после совпали. Предупреждений `MaxListenersExceededWarning` не было. По журналу подготовки [релиза 0.0.348](https://github.com/singlepagestartup/singlepagestartup/releases/tag/0.0.348) миграция и начальное заполнение ранее прошли на восстановленной копии базы. В ходе этого разбора полную миграцию не повторяли. Суточная проверка журналов production, указанная в [#373](https://github.com/singlepagestartup/singlepagestartup/issues/373), остаётся неподтверждённой.
- **Остальные проверки.** Прошли 58 тестов кэша, синхронизации, middleware и маршрутов авторизации, 110 тестов HTTP-ошибок и 26 тестов MCP. Валидатор Workspace прошёл на обоих слоях. Выборочные тесты запускались напрямую. Общая команда `test:file` по-прежнему падает, см. [#240](https://github.com/singlepagestartup/singlepagestartup/issues/240).
- **Границы решений.** В [#281](https://github.com/singlepagestartup/singlepagestartup/issues/281) и [#359](https://github.com/singlepagestartup/singlepagestartup/issues/359) возможность улучшения сохранилась. Их закрыли из-за отсутствия в материалах проекта подтверждённой задержки входа или данных о регулярных затруднениях с ручными платежами. При появлении таких данных задачи стоит открыть снова. По [#336](https://github.com/singlepagestartup/singlepagestartup/issues/336) и [#337](https://github.com/singlepagestartup/singlepagestartup/issues/337) для окончательного решения требуется закрытая проверка.
