---
date: 2026-12-20T19:47:45+03:00
last_updated: 2026-12-20T19:31:56Z
issue_number: 367
repository: singlepagestartup
topic: "Модульная Singlepage/Startup-композиция MCP"
status: approved
---

# План реализации #367 — модульная Singlepage/Startup-композиция MCP

## Overview

Организовать MCP по принятому в SPS принципу Singlepage → Startup. Проект сможет добавлять собственные инструменты, ресурсы, prompts и инструкции, явно переопределять унаследованные определения и пользоваться действующими проектными SDK и бизнес-сервисами через обычные точки входа фреймворка.

## Current State Analysis

- `createMcpServer()` создаёт сервер, передаёт identity, общий текст instructions и лимит 10 000 элементов входных аргументов. Три регистратора импортируются напрямую из `content-management.ts`. Stdio и каждый новый экземпляр HTTP-сессии используют эту фабрику. (apps/mcp/actions.ts:1–29, apps/mcp/index.ts:1–12, apps/mcp/http.ts:229–253)
- Базовый каталог — 22 tools, 3 resources и 1 prompt. Определения и вызовы регистрации находятся в одном файле, а операции и schemas уже отделены в `apps/mcp/lib/content-management/`. (apps/mcp/content-management.ts:79–641)
- `mcpCapabilities` используется публичной server card. Host проверяет и публикует эту карту. Внутренний MCP-клиент RBAC использует discovery tools, описания и schemas. (apps/mcp/lib/server-card.ts:46–55, apps/host/app/.well-known/mcp/server-card.json/route.ts:29–92, libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/profile/mcp/singlepagestartup-client.ts:204–250)
- MCP импортирует действующие SDK model/server exports. Обычный вызов через API уже достигает Startup Service при совместимом SDK-контракте. Локальный preview стандартной операции валидирует schema, commit вызывает SDK. (apps/mcp/lib/content-management/registry.ts:97–113,347–391, apps/mcp/lib/content-management/operations.ts:841–883)
- Общие тесты ожидают конкретный базовый каталог и guidance. После появления проектных overrides базовые тесты должны получать контролируемый Singlepage-каталог с пустым Startup. (apps/mcp/content-management.spec.ts:91–128,256–290, apps/mcp/actions.spec.ts:24–125, tools/dev/mcp-auth.test.ts:397–436)

### Key Discoveries

- SPS уже предоставляет публичные реестры с наследованием Singlepage → Startup, например Telegram commands, UI variants и Markdown. Публичный SDK и DI также поддерживают замену реализации сервиса. (libs/modules/agent/models/agent/backend/app/api/src/lib/service/startup/index.ts:3–20, libs/modules/blog/models/article/frontend/component/src/lib/variants.ts:1–7, libs/shared/frontend/api/src/lib/markdown/variants.ts:153–239, libs/shared/backend/api/src/lib/app/bootstrap.spec.ts:86–132)
- Проверен исходный архив `@modelcontextprotocol/sdk@1.32.2` из npm cache. Integrity совпадает с lockfile. SDK отвергает повторную регистрацию tool/prompt по имени, фиксированного resource по URI и resource template по имени. Обработчик фиксированного resource вызывается по URI. Установки проекта для проверки не потребовалось. (SDK tarball `dist/esm/server/mcp.js`:398–445,527–545,753–789)
- В SDK schema и callback типизированы совместно, инструкции передаются конструктору, а capabilities регистрируются до подключения транспорта. Это позволяет сначала разрешить эффективный каталог и затем создать отдельный MCP-экземпляр. (SDK tarball `dist/esm/server/mcp.d.ts`:113–114,161–168,192–196,261–272; `dist/esm/server/index.js`:49–52,82–90,259–269)
- Bun 1.3.6 в нейтральной временной проверке успешно подставил test-only модуль через `--preload` и `mock.module` при запуске обычного entrypoint. Этот механизм пригоден для проверки реальных HTTP/stdio-процессов с пустым и тестовым Startup без проектных тестовых переключателей в основном приложении.

## Desired End State

| Потребность | Ожидаемое наблюдаемое поведение |
| --- | --- |
| Наследование | Пустой Startup предоставляет прежние 22 tools, 3 resources, 1 prompt, schemas, annotations, ответы, базовые instructions и identity. |
| Добавление | Проект объявляет новую регистрацию в Startup. MCP Client обнаруживает её вместе с унаследованными возможностями и успешно вызывает соответствующий обработчик. |
| Переопределение | Проект явно замещает существующее определение, включая schema аргументов, описание, annotations и callback. В discovery доступна единственная эффективная регистрация под прежним идентификатором. Остальные наследуются. |
| Guidance | Сервер при пустом Startup возвращает действующий текст без изменений. Проект может добавить server instructions и явно переопределить tool-specific instructions, guide resources и prompts. |
| Единая публикация | HTTP, stdio и server card получают каталог из одной композиции. Новый сервер регистрирует каждое определение один раз; закрытие одного экземпляра не затрагивает другой. |
| SDK/API | Операции используют публичные SDK проекта и действующий Startup Service. Caller identity, route permissions и проверки принадлежности выполняются по существующему контракту API. |

## Scope

Изменения сосредоточены в `apps/mcp`, проверках его действующих потребителей и документации. Существующие операции SDK/API используются как граница бизнес-логики. Все новые BDD fixtures и документированные примеры описывают универсальные возможности фреймворка и используют нейтральные тестовые данные.

Схемы БД, migrations, seeds, OAuth, permission policies и форматы стандартных SDK API относятся к действующим контрактам. Проектные бизнес-операции определяются в соответствующем проекте через Startup и SDK.

## Implementation Approach

Принять декларативный реестр MCP-регистраций по образцу существующих effective registries SPS. Определение каждой функции включает идентичность, SDK configuration и типизированный обработчик. Композиция сначала объединяет Singlepage с явно объявленными дополнениями и заменами Startup, проверяет всю конфигурацию и затем регистрирует итоговые определения на новом `McpServer`.

### Размещение и работа разработчика

Ближайший пример в SPS — генератор Telegram-ответов в Host. У каждой операции есть именованный каталог, а общий реестр выбирает вариант из Singlepage и Startup. У MCP ту же роль играет публичная регистрация с именем инструмента или prompt, либо с URI ресурса. Для неё достаточно одного `index.ts` с описанием, схемой и обработчиком. Типы и бизнес-операции, которыми уже владеют другие части SPS, подключаются по импорту. (apps/host/app/api/telegram-generator/response/singlepage/variants.ts:1–20, apps/host/app/api/telegram-generator/response/variants.ts:1–7)

| Изменение проекта | Где работает разработчик | Что увидит клиент |
| --- | --- | --- |
| Новый инструмент | Создаёт `content-management/startup/<имя>/index.ts` и добавляет определение в `startup/index.ts`. Обе папки находятся внутри `apps/mcp`. | Новый ключ появляется рядом с базовыми после запуска обновлённого сервера. |
| Новые аргументы или новое описание у `model-record-find` | В Startup импортирует базовое определение из `singlepage/models/model-record-find` и объявляет явный override. При делегировании базовому обработчику преобразует новые аргументы в его тип и передаёт контекст вызова. | Discovery показывает новое описание и схему. Поиск выполняет выбранный обработчик. Базовая операция сама валидирует прежний формат аргументов. (apps/mcp/content-management.ts:307–326, apps/mcp/lib/content-management/operations.ts:332–361) |
| Другое бизнес-правило для всех потребителей | Меняет Startup Service владельца за существующим SDK/API. При совместимом контракте регистрация инструмента наследуется целиком. | Чтение или запись через API выполняет проектный сервис. Локальный preview требует отдельной проверки, если проект изменил смысл предварительного расчёта. (apps/mcp/lib/content-management/ecommerce-catalog.ts:44–62, apps/mcp/lib/content-management/operations.ts:869–882) |
| Новые указания агенту | Добавляет общий блок в Startup, уточняет описание нужного инструмента либо публикует обновлённое руководство через его tool и resource. | Клиент получает указания в поддерживаемом им канале. Связанные tool и resource читают один текст руководства. (apps/mcp/README.md:35–58, apps/mcp/content-management.ts:79–104,197–211) |

Публичный `content-management/index.ts` собирает слои один раз для данной конфигурации. Каталог Singlepage явно перечисляет базовые операции, Startup перечисляет только проектные. Файлы в папках приобретают значение при импорте их реестром. Действующий `lib/content-management/registry.ts` по-прежнему обнаруживает SDK моделей и связей. Им пользуются также утилиты вне MCP. (apps/mcp/lib/content-management/registry.ts:90–117, tools/runtime/module-widget-links.ts:259–265)

**Проверка осуществимости.** На Bun 1.3.6 с закреплённым MCP SDK 1.32.2 нейтральный пример загрузил папки Singlepage, Startup и публичный индекс. Через `InMemoryTransport` официальный клиент увидел у базового `lookup` аргумент `id`, а у проектного под тем же именем — `slug` и новое описание. Проектный обработчик передал базовому преобразованный аргумент. Второй инструмент вернул исходный результат в обеих конфигурациях. Пример использовал два явно выбранных набора определений. Проверка автоматического объединения, двух транспортов SPS и смонтированного API входит в этапы ниже.

### Контракт идентичности

| Категория | Ключ | Допустимая явная замена |
| --- | --- | --- |
| Tool | name | Описание, annotations, input/output schema, обработчик. Имя вызова сохраняется. |
| Prompt | name | Описание, schema аргументов и генератор сообщения. Имя сохраняется. |
| Fixed resource | Канонический URI | Метаданные и обработчик чтения, URI и name сохраняются. |
| Resource template | name регистрации | Метаданные, URI template и обработчик по SDK. Совпадающий literal template проверяется дополнительно. |

Типизированный контракт отражает стандартные overloads SDK для fixed resources и resource templates. Проект вправе использовать template и completable arguments через SDK. При наличии completion-handler или completable prompt соответствующая capability учитывается при формировании server card.

- `add` создаёт новый ключ в своей категории. Повтор существующего ключа вызывает ошибку.
- `override` явно указывает существующий базовый ключ и передаёт полное новое определение. Неизвестный ключ и повторное переопределение вызывают ошибку. Для обёртки исходного обработчика доступны именованные типизированные Singlepage-определения.
- Имена tools и prompts разрешаются в собственных категориях. Для resources проверяются canonical URI, name и совпадения literal URI patterns для templates. Одинаковые names в разных категориях законны, как у базовых guide tool/resource.
- Фиксированный URI нормализуется единообразно при проверке и регистрации. Разные resource template patterns используют предусмотренные SDK правила сопоставления.
- При замене сохраняется место исходной записи. Новые записи добавляются в порядке декларации Startup. Весь итоговый каталог проверяется до регистрации. Ошибка указывает категорию, ключ и причину.
- Типы input schema и callback связываются в generic helper при объявлении определения. Разнородный каталог хранит ключ и готовую типобезопасную функцию регистрации. Callback не расширяется до общего небезопасного типа при merge.
- Именованные определения допускают переиспользование исходной schema и handler. Для экземплярного состояния обработчик может создаваться в момент регистрации конкретного сервера. Зарегистрированные SDK handles принадлежат конкретному экземпляру.
- При точечной замене разработчик указывает изменяемые поля и использует остальные из типизированного базового определения. Функция регистрации создаётся для конечных метаданных, схемы и обработчика. Замена только описания наследует актуальные schema и handler.
- `MCP_SERVER_INSTRUCTIONS` служит базовой строкой. Непустые проектные блоки присоединяются в порядке декларации один раз. Tool-specific guidance, содержимое resource и prompt входят в соответствующие заменяемые определения. Парные guide tool/resource могут использовать общую проектную структуру данных.

## Phase 1: Контракт регистрации и композиция Singlepage → Startup

### Overview

Создать единый типизированный контракт MCP-регистраций и точку проектного расширения внутри существующего владельца `content-management`.

### Changes Required

#### 1. Размещение и публичные точки входа

**Files**:

- `apps/mcp/content-management/index.ts` вместо `apps/mcp/content-management.ts`
- `apps/mcp/content-management/types.ts`
- `apps/mcp/content-management/registrations.ts`
- `apps/mcp/content-management/singlepage/index.ts`
- `apps/mcp/content-management/startup/index.ts`

**Why** — текущий файл регистрации разросся до нескольких функциональных групп. Правило размещения SPS предусматривает перенос такого файла в одноимённую папку с `index.ts`. Публичный индекс сохраняет существующую точку импорта.

**Changes**:

- В `types.ts` описать interfaces для tool, resource, resource template, prompt и набора проектных регистраций/instructions. Использовать SDK generics и типы Zod.
- В `registrations.ts` создать локальные типизированные функции объявления регистраций (`defineTool`, `defineResource`, `defineResourceTemplate`, `definePrompt`), проверки, объединения и регистрации эффективного каталога на экземпляре MCP. Контракты MCP-регистраций принадлежат этому пакету приложения. `lib/content-management/types.ts` продолжает описывать операции над SDK-сущностями.
- `singlepage/index.ts` объявляет базовые группы. `startup/index.ts` — постоянная точка проектной композиции. Версия SPS экспортирует пустые списки и пустой блок инструкций.
- Публичный `content-management/index.ts` сохраняет действующие функции `registerTools`, `registerResources` и `registerPrompts`. Пока базовые регистрации переносятся, они продолжают работать через существующие вызовы SDK. Эффективная регистрация всех групп подключается в Phase 2 после переноса определений.
- Публичная композиция читает оба слоя. Startup при переиспользовании импортирует конкретное базовое определение, Singlepage импортирует локальные контракты и существующие помощники. Такая направленность сохраняет ациклическую цепочку.

### Success Criteria

#### Automated Verification

- [x] `npx tsc --noEmit -p apps/mcp/tsconfig.json` проходит с различными схемами инструментов, prompts и resource overloads.
- [x] BDD композиции подтверждают новый ключ, намеренную замену, наследование, дубликат базовой/проектной регистрации, неизвестную цель override, совпадение имён в разных категориях и ошибку до вызова регистраторов.
- [x] `node tools/agents/code-placement.mjs` подтверждает корректное размещение файлов.

#### Manual Verification

- [ ] Новый проектный инструмент или override можно описать в Startup, используя документированные типы и базовые определения.
- [ ] Прослежена цепочка импортов от публичной композиции до Singlepage/Startup без циклов.

## Phase 2: Разделить базовый каталог по функциональным группам

### Overview

Перенести текущие регистрации в Singlepage-группы с неизменными протокольными контрактами. Каждую операцию представить именованным определением, пригодным для явного наследования или замены.

### Changes Required

#### 1. Базовые определения

**Files**:

| File | Ответственность |
| --- | --- |
| `singlepage/guidance/<имя>/index.ts` | По папке для `project-guide`, `content-operations-guide` и `solve-singlepagestartup-task`. Каждое руководство экспортирует tool и resource с общим источником данных. |
| `singlepage/discovery/<имя>/index.ts` | `module-list` экспортирует tool и resource. У `model-schema` и `relation-schema` свои определения. |
| `singlepage/models/<имя>/index.ts` | Семь отдельных `model-record-*`, включая `model-record-find`. |
| `singlepage/relations/<имя>/index.ts` | Семь отдельных `relation-record-*`. |
| `singlepage/host/page-preview/index.ts` | Предварительный просмотр страницы через SDK моделей и связей её графа. |
| `singlepage/ecommerce/<имя>/index.ts` | Отдельные `ecommerce-offer-create` и `ecommerce-catalogue-attribute-set`. |
| `apps/mcp/content-management/singlepage/index.ts` | Базовая композиция всех групп |

**Changes**:

- Перенести имена, заголовки, описания, annotations, Zod schemas, URI, callback и форматы ответов из текущего `content-management.ts`.
- Пути `singlepage/…` в таблице указаны от `apps/mcp/content-management/`. Папка носит имя операции, по которому её ищет MCP-клиент. У `module-list` ресурс доступен по прежнему URI `singlepagestartup://modules`. Файлы схем и вычислений остаются у действующих владельцев в `lib` или SDK. Для новой проектной функции достаточно её определения и записи в реестре Startup.
- Экспортировать отдельные типизированные определения, чтобы Startup мог импортировать одно из них, переиспользовать schema/handler или полностью задать новую реализацию.
- Сохранить последовательность регистрации ресурсов, инструментов и prompts. Инструменты в действующем каталоге идут от Ecommerce и guides к discovery schemas, model CRUD, relation CRUD и page preview.
- Использовать существующие `apps/mcp/lib/content-management/{registry,operations,schemas,auth,response,ecommerce-catalog,host-graph}.ts` и `apps/mcp/lib/guidance.ts`. Ошибки, передача caller auth и бизнес-операции продолжают проходить через действующие helpers и server SDK. Обёртка обработчика сохраняет конкретные типы аргументов и действующий формат ответа при исключении.
- Подключить все названные группы к Singlepage registry. Публичный индекс вызывает объединение с Startup и предоставляет эффективные `registerTools`, `registerResources` и `registerPrompts`.
- Оставить существующий реестр SDK сущностей отдельно от реестра MCP-регистраций. Каждая новая прикладная регистрация использует принадлежащую бизнес-модулю SDK-операцию.

#### 2. Совместимость базовых проверок

**Files**: `apps/mcp/content-management.spec.ts`, связанные существующие tests для operations, registry, guides и Ecommerce.

**Changes**:

- Базовые тесты явно используют Singlepage с пустым Startup. Все 22 инструмента и 3 URI проверяются по фактической регистрации и выдаче протокола, включая контракт annotations, schemas и ответы.
- Сохранить существующие проверки dryRun, CRUD, вызовов SDK, передачи заголовков авторизации и guidance. Объединить эквивалентные проверки одного поведения по BDD-конвенции.
- Для проектного переопределения использовать отдельный нейтральный fixture. Он заменяет одну базовую функцию и добавляет другую. Во второй версии тестовой базы появляется ещё один инструмент. С тем же Startup клиент сразу видит его и прежнюю проектную замену.

### Success Criteria

#### Automated Verification

- [x] `npx nx run mcp:jest:test` проходит. Пустой Startup даёт полный базовый каталог 22/3/1 и прежние инструкции.
- [x] Базовые проверки проходят также при наличии непустого проектного Startup, поскольку работают с контролируемой пустой композицией.
- [x] Тесты операций проверяют прежние схемы, ответ, dryRun и передачу вызывающей identity.

#### Manual Verification

- [ ] Проект импортирует одно определение по пути конкретной операции. Удаление её override из Startup возвращает действующую базовую версию после перезапуска.
- [ ] Бизнес-операции остались в существующих SDK/API services.

## Phase 3: Единая фабрика, инструкции и discovery

### Overview

Подключить effective registry к существующему публичному `createMcpServer()`, через который работают оба транспорта.

### Changes Required

**Files**:

- `apps/mcp/actions.ts`, `apps/mcp/content-management/index.ts`
- `apps/mcp/lib/server-card.ts`, `apps/mcp/lib/server-card.spec.ts`
- `apps/mcp/index.ts`, `apps/mcp/http.ts` (проверка действующих entrypoints)
- `apps/mcp/actions.spec.ts`

**Changes**:

- `actions.ts` сохраняет публичные `createMcpServer()` и `mcpCapabilities`. Оба используют один действующий каталог. Отдельный `McpServer` создаётся с эффективной строкой инструкций и текущими `getMcpServerInfo()` и `maxToolInputElements: 10_000`.
- Регистрировать проверенный каталог до подключения транспорта. Каждый вызов фабрики создаёт собственный экземпляр и его регистрации, включая принадлежащие ему SDK handles.
- Публичная server card получает категории capabilities из этого же каталога. Учитывать completions при наличии SDK completion callback или completable prompt-аргумента, используя публичные API SDK. Пустой Startup сохраняет `resources/tools/prompts: true`, name и version.
- SDK initialize, Host discovery route и внутренний RBAC MCP client продолжают получать текущий wire contract. Публикация новых регистраций происходит через listTools/listResources/listResourceTemplates/listPrompts и их обычные вызовы.
- HTTP-сессии и stdio продолжают вызывать ту же фабрику. Тестовые определения подставляются test-only fixture в модуль Startup, поэтому реальные процессы проходят штатный entrypoint.
- В тесте server card фабрика и HTTP-обработчик карты загружают одну и ту же конфигурацию Startup. Это позволяет сравнить опубликованные категории с реальным ответом initialize для этого проекта.

### Success Criteria

#### Automated Verification

- [x] `actions.spec.ts` проверяет initialize instructions, актуальные tool/resource/prompt lists, их вызовы и ограничение входных аргументов.
- [x] `server-card.spec.ts` сравнивает категорийную карту с фактическим initialize для пустого и непустого Startup, включая completion-capability при её использовании.
- [x] `npx nx run host:jest:test --args='--runTestsByPath apps/host/app/.well-known/ai-catalog.json/route.spec.ts'` выполняет сценарии Host discovery. В выводе Jest указан этот файл и число пройденных проверок.

#### Manual Verification

- [ ] При запуске stdio и HTTP через обычные entrypoints клиент получает одну и ту же effective композицию.
- [ ] Серверная карта и Host публикуют соответствующее identity и capabilities.

## Phase 4: BDD, документация и downstream-совместимость

### Overview

Подтвердить работу расширения на нейтральных примерах через реальный MCP-клиент, включая наследование, явную замену и использование проектной реализации API.

### Changes Required

#### 1. Проверка контракта расширения

**Files**: `apps/mcp/actions.spec.ts`, `apps/mcp/content-management/registrations.spec.ts`, `apps/mcp/content-management/startup-composition.spec.ts`, нейтральные определения в `apps/mcp/content-management/fixtures/`.

**Changes**:

- Тестовый Startup добавляет простой read-only tool с самостоятельной schema, resource и prompt; заменяет один существующий tool новым описанием, Zod schema и handler, resource — новым ответом по тому же URI, prompt — новым результатом. Fixture включает template resource и completable prompt для проверки SDK-совместимости, а также дополнительную server instruction.
- Через официальный SDK Client в `InMemoryTransport` проверить discovery, вызов нового и заменённого tool с валидными аргументами, чтение добавленного и заменённого resource, `getPrompt`, шаблон resource и completion. Проверить, что прежняя схема заменённого инструмента больше не применяется и унаследованная соседняя функция доступна.
- На примере одной операции проверить частичную замену описания с унаследованными аргументами и результатом. Для варианта с новой схемой проверить преобразование аргументов перед вызовом базового обработчика. Для изменённого руководства сравнить данные, прочитанные клиентом через tool и resource. Отдельно проверить ссылки на унаследованные имена из prompt.
- Ошибка duplicate add, unknown override, повтор override и конфликт URI/name определяется до регистрации. Межкатегорийные совпадения идентификаторов остаются допустимыми.
- Для template, отсутствующего в базовом SPS, проверку явной замены и коллизии имени/шаблона выполнить на нейтральных переданных определениях.
- Два экземпляра одного каталога получают по одной регистрации каждого ключа. Тестовый handler с экземплярным состоянием позволяет проверить независимость экземпляров.

#### 2. Проверка реальных транспортов и SDK

**Files**: `tools/dev/mcp-auth.test.ts`, test-only preload в `tools/dev/mcp-auth/`, `apps/api/specs/integration/mcp-startup.integration.spec.ts`.

**Changes**:

- Расширить существующий runtime fixture для HTTP OAuth, использующий loopback RBAC и SDK. Базовые проверки запускать с пустым Startup preload. Отдельная проверка запускает фактические `http.ts` и `index.ts` с нейтральным Startup preload. SDK Streamable HTTP и Stdio clients обнаруживают и выполняют одинаковые расширения. Два обычных HTTP-соединения получают независимые серверные сессии.
- В файле preload подключить имеющиеся типы Bun для `bun:test`. Провести проверку TypeScript для всего `apps/mcp`, включая fixture. (apps/mcp/tsconfig.json:1–4, tsconfig.base.json:25)
- В HTTP-сценарии read-only инструмент через публичный Subject SDK делает обычный API read и возвращает идентификатор авторизованного Subject. Проверить сохранение caller Authorization на API. Общий сценарий для HTTP и stdio использует инструмент, которому не требуется HTTP-контекст.
- Отдельный API integration BDD использует действующую модель (например Article) и scoped `createAppAssembly/overrideServiceWith` для различимой тестовой замены Startup Service. Через реальный generic MCP read, публичный server SDK и смонтированный стандартный API Controller проверить получение проектного результата и штатный отказ при отсутствии доступа. Использовать принятый API integration fixture и подключённую БД; при общей транзакции выполнить rollback, при отдельных HTTP-подключениях очистить только созданные fixture-записи.
- Смонтировать контроллер из той же корневой сборки API, в которой заменён сервис. Задать тестовый API origin до импорта SDK. Направить HTTP-запрос SDK в этот Hono router по существующему образцу и проверить результат, характерный для заменённого метода. (apps/api/specs/integration/module-registry.integration.spec.ts:29–39,95–110, libs/shared/backend/api/src/lib/app/bootstrap.ts:115–124)
- Сохранить тесты preview/commit. Preview generic create валидирует действующую schema локально, а commit делегирует API. Отдельный BDD подтверждает, что эта граница сохраняется при проектной замене сервиса.

#### 3. Документация проекта

**File**: `apps/mcp/README.md`.

**Changes**:

- Описать структуру Singlepage/Startup, публичный контракт typed definitions и порядок регистрации.
- Дать минимальные универсальные примеры add и explicit override с переиспользованием базового handler, заменой schema и добавлением инструкций.
- Объяснить identity rules, случайные конфликты, фиксированные resource URI и resource templates, пустой Startup, композирование tool guidance, чтение ресурсов и prompt.
- Описать адаптацию дочернего проекта с прямыми imports/register calls, инструкциями или проектными assertions в общих файлах. Точный пример использует только демонстрационное расширение.
- Объяснить проверяемый путь инструмента через публичный SDK и проектный API service. Подсказки MCP направляют агента, а разрешения проверяет API.

### Success Criteria

#### Automated Verification

- [x] `npx nx run mcp:jest:test`
- [x] `npx tsc --noEmit -p apps/mcp/tsconfig.json`
- [x] `npx nx run mcp:eslint:lint`
- [x] `MCP_TEST_REDIS_PORT=<isolated-redis-port> bun test --no-env-file --timeout 30000 tools/dev/mcp-auth.test.ts` с выделенным тестовым Redis, как описано в существующем README.
- [x] `npx nx run api:jest:integration --args='--runTestsByPath apps/api/specs/integration/mcp-startup.integration.spec.ts'` — пройден. Смонтированный API использует тестовый Startup Service со своим состоянием в памяти.
- [ ] `npm run check:sdk-imports`, `npm run check:module-dependencies`, `node tools/agents/code-placement.mjs`, `git diff --check`. Два аудита всего репозитория сообщают о прежних нарушениях. В 44 изменённых исходниках нарушений именования SDK нет. Проверки размещения и diff прошли.

#### Manual Verification

- [ ] Проверено подключение одного реального MCP-клиента к stdio и HTTP. Видны базовые и нейтральные добавленные определения; ответ переопределённого инструмента соответствует проектному handler.
- [ ] Проверены инструкции из initialize, guide tool/resource и prompt. В server card проверены identity, endpoint и категории возможностей.
- [ ] README позволяет создать универсальное Startup-расширение на чистом SPS без изменения унаследованных файлов.
- [ ] Выполнен review полного diff согласно `.agents/workflows/engineering/review_pr.md`.

## Testing Strategy

BDD ориентированы на результат пользователя/клиента. Базовый каталог проверяется изолированно от фактических проектных Startup definitions.

| Given | When | Then |
| --- | --- | --- |
| Пустой Startup | MCP client подключается | Полный базовый каталог, штатные схемы и инструкции доступны. |
| Startup с нейтральными add и override definitions | Client получает списки, вызывает tool, читает resource и получает prompt | Новые определения доступны, заменённые дают проектный результат, остальные наследуются. |
| Startup с случайным дубликатом либо неизвестным override | Фабрика разрешает каталог | Конфигурация отклонена с идентификатором конфликтной записи до подключения транспорта. |
| Два независимых сервера/HTTP-сессии | Клиенты параллельно выполняют тестовое действие | Изменение тестового состояния и закрытие одного экземпляра не затрагивают другой. |
| OAuth Subject и нейтральный инструмент SDK read | Клиент делает вызов | API получает действующую авторизацию, возвращён правильный субъект. |
| Проектный API Service с тестовой заменой метода | Стандартный MCP вызывает публичный SDK | Возвращается различимый результат действующего Service. Неразрешённый caller получает штатный отказ API. |

Пользовательская поверхность задачи — MCP protocol и публичная server card, поэтому основной способ проверки — реальный MCP Client и существующие API integration scenarios. Сценарий Host discovery включён в существующие тесты route.

## Performance Considerations

Композиция каталога выполняется при создании/подготовке эффективной конфигурации, а регистрация — при создании нового экземпляра MCP. Операции используют существующие SDK и API. Таблица определений не должна становиться состоянием HTTP-сессии или содержать данные пользователя; экземплярные handlers и request context создаются в соответствующей области действия.

## Migration Notes

Для проектно пустого Startup наследование обеспечивает прежний каталог. Изменение касается дочерних проектов, самостоятельно расширявших общие файлы MCP.

- После получения изменённого SPS сверить собственные регистрации, imports, server instructions и тесты с новым публичным каталогом. Перенести проектные definitions и их tests в своё Startup. Использовать `add` для новых ключей и explicit `override` для сознательной замены базового определения.
- Сохранить действующий SDK/API, schema, callback и авторизацию каждой операции. Проектные инструкции передать через дополнительный блок guidance. Общие тесты используют базовую композицию, проектные tests — свои additions/overrides.
- Проверить оба транспорта, discovery, вызов проектного инструмента, inherited registrations и читаемые инструкции после адаптации. При изменении проекта применить его собственные проверки доступа и результата операции.
- Код изменения в downstream оформляется отдельно после интеграции upstream. В коммите реализации механизма расширения указать `Downstream-Impact: required`, условия адаптации, действия проекта и проверку согласно `.agents/contracts/engineering/downstream-migrations.md`.

## References

- [Исходный тикет и согласованный объём](../../tickets/singlepagestartup/ISSUE-367.md)
- [Исследование](../../research/singlepagestartup/ISSUE-367.md)
- [Журнал процесса](../../processes/singlepagestartup/ISSUE-367.md)
- `AGENTS.md`, `.agents/contracts/engineering/code-placement.md`, `.agents/contracts/engineering/module-dependencies.md`, `.agents/contracts/engineering/backend-code-style.md`, `README.md` (Service layer и BDD).

<!-- Last synced at: 2026-12-20T18:05:35Z -->
