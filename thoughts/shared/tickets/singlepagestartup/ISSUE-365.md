# Issue #365: Завершить разделение Controller и Service на singlepage/startup и проверять структуру из #108

- URL: https://github.com/singlepagestartup/singlepagestartup/issues/365
- Статус GitHub issue: OPEN
- Статус GitHub Project при входе: Research Needed (подтверждён в родительской сессии)
- Создано: 2026-10-05T09:19:01Z
- Метки: `size:medium`, `area:api`
- Снимок описания: 2026-12-20

## Согласованный объём #365

Базовая ревизия — `bd72383cf3`, 213 действующих моделей и связей. Дочерний проект должен иметь возможность изменить обработчик, метод SDK, набор полей или список вариантов в своём слое Startup. Обычные HTTP-запросы, импорты SDK и инструменты генерации должны видеть это изменение через прежние публичные точки входа. Поимённый список сущностей и исключений приведён в [инвентаре](../../research/singlepagestartup/ISSUE-365-inheritance-inventory.md).

| Часть сущности | Результат и граница работ |
| --- | --- |
| Controller и Service | Привести к структуре #108 **51 корневой Controller** из 52 плоских. Исправление Blog Article Controller принадлежит [#364](https://github.com/singlepagestartup/singlepagestartup/issues/364). Общая проверка учитывает все 213 Controller и 213 уже разделённых Service, в том числе CRM Step и Knowledge Chunk/Source. Для вложенных операций проверить путь от вызова до исполняемого класса. Если проектный обработчик обходится прямым импортом или созданием класса Singlepage, подключить его через Startup. 185 файлов Controller и 105 файлов Service без одноимённой пары — перечень для проверки, включая внутренние типы и функции. |
| Repository, App, Configuration и bootstrap | По одной реализации на сущность. Запросы, блокировки и транзакционные записи принадлежат Repository, правила dump/seed — Configuration, сборка DI — bootstrap. Специализированная SQL-логика и её существующие файлы остаются у своего владельца. |
| Drizzle | Вынести inline-поля в `fields/{singlepage,startup,index}.ts` у **137 сущностей** (2 модели и 135 связей). Все 213 таблиц должны строиться из итоговых полей. Сохранить одну Table, схемы insert/select, действующие ограничения и историю миграций каждой сущности. Структурный перенос должен давать нулевую разницу DDL относительно базовой ревизии. |
| SDK Model | У **170** существующих списков выделить `sdk/model/src/lib/variants/{singlepage,startup,index}.ts`. Публичный SDK Model продолжает экспортировать `variants` и прежние именованные константы. Сохранить порядок и тип списков (87 readonly, 83 mutable), специализированные DTO и 43 контракта без массива. |
| SDK Client и Server | Разделить **48** существующих Client SDK и **31** Server SDK. Проверить импорты и вызовы через прежние публичные имена, в том числе для специализированных маршрутов. 17 сущностей имеют только Client SDK. |
| Frontend Component и Markdown | Проверить потребителей итоговых вариантов и переопределение через действующие реестры. Объём включает совместимость 185 существующих компонентов и 213 Markdown-пакетов. Создание недостающих UI-пакетов, переделка Studio и новая политика публикации выходят за границы задачи. |

### Генераторы и критерии приёмки

- [ ] Nx-генераторы новой модели и связи создают оба слоя Controller/Service и SDK Client/Server, рабочий импорт `../singlepage` в Server SDK модели, поля Drizzle и отдельный список вариантов SDK Model. Smoke-тест компилирует сгенерированные публичные импорты и вызывает отличимое переопределение. Проверка структуры обнаруживает пропущенный слой, цикл и экспорт базы вместо Startup.
- [ ] Генератор Markdown читает старое объявление `variants` и новый публичный реэкспорт. Базовые и проектные варианты регистрируются в своём слое. Повторная синхронизация сохраняет ручные Startup-файлы, рендереры и отключённые политики. Новый ключ появляется в Admin и MCP, если они потребляют список этой сущности. Публичный Markdown для проектного ключа требует явного разрешения.
- [ ] Настоящие bootstrap и HTTP используют Startup Controller и эффективный Service. Сохраняются маршруты, middleware, права, транзакции и кэш. Для пяти связей, у которых Admin V2 определяет доступность форм по пути контроллера, сравнить формы и действия до и после переноса. Сохранить порядок зависимостей модулей SPS.
- [ ] Для базовой схемы сравнить колонки, порядок, defaults, индексы, FK и CHECK. На примере проектного поля проверить Drizzle Table, Zod, запись и чтение через Repository и регистрацию Consistency. API продолжает применять свои ограничения `variant` независимо от нового списка SDK.
- [ ] На тестовом примере дочернего проекта проверить обновление с базовой ревизии в двух случаях — без локальных правок и с собственными обработчиком, методом SDK, полем, вариантом и Markdown policy. Прежние импорты и сохранённые значения работают после обновления и повторной генерации. Для правок в бывших плоских файлах описать перенос в конкретные Startup-файлы, проверку внутренних импортов и воспроизведение результата через API и SDK. Инструкции для затронутых проектов оформить по [контракту downstream](../../../../.agents/contracts/engineering/downstream-migrations.md).

Источник границ — [исследование #365, раздел 9](../../research/singlepagestartup/ISSUE-365.md#9-уточнение-границ-наследования-app-configuration-repository-и-sdk-model) и подтверждение владельца от 20 декабря 2026 года. Ниже сохранено исходное описание GitHub на октябрьской ревизии.

## Проблема

Требование #108 о структуре `singlepage → startup → index` выполнено не во всех backend Controller и Service. У CRM Step и Knowledge Chunk/Source классы по-прежнему определены в корневых `controller/index.ts` и `service/index.ts`; подпапок `singlepage/` и `startup/` нет.

Для этих моделей отсутствует предусмотренный слой проектного наследования. При добавлении Startup-подкласса наследование через `../index` и последующее переключение корневого экспорта на Startup создаёт циклический импорт. Прямое подключение Startup из bootstrap обходит публичный индекс. Стандартная структура позволяет расширять модель, сохраняя базовую реализацию SPS отдельно.

## Подтверждение

Upstream: `main`, коммит `199b62537d2416694c74763bced51e28a9c219ea`. Дата проверки: 2026-10-05.

В каждой из перечисленных папок на этом коммите находится только `index.ts`:
| Модель | Controller | Service |
| --- | --- | --- |
| CRM Step | [Controller](https://github.com/singlepagestartup/singlepagestartup/blob/199b62537d2416694c74763bced51e28a9c219ea/libs/modules/crm/models/step/backend/app/api/src/lib/controller/index.ts) | [Service](https://github.com/singlepagestartup/singlepagestartup/blob/199b62537d2416694c74763bced51e28a9c219ea/libs/modules/crm/models/step/backend/app/api/src/lib/service/index.ts) |
| Knowledge Chunk | [Controller](https://github.com/singlepagestartup/singlepagestartup/blob/199b62537d2416694c74763bced51e28a9c219ea/libs/modules/knowledge/models/chunk/backend/app/api/src/lib/controller/index.ts) | [Service](https://github.com/singlepagestartup/singlepagestartup/blob/199b62537d2416694c74763bced51e28a9c219ea/libs/modules/knowledge/models/chunk/backend/app/api/src/lib/service/index.ts) |
| Knowledge Source | [Controller](https://github.com/singlepagestartup/singlepagestartup/blob/199b62537d2416694c74763bced51e28a9c219ea/libs/modules/knowledge/models/source/backend/app/api/src/lib/controller/index.ts) | [Service](https://github.com/singlepagestartup/singlepagestartup/blob/199b62537d2416694c74763bced51e28a9c219ea/libs/modules/knowledge/models/source/backend/app/api/src/lib/service/index.ts) |

Указанный при ревью `rbac/models/action/backend/app/api/src/lib/controller/index.ts` уже соответствует требованию: он экспортирует `./startup`, а [Startup Controller](https://github.com/singlepagestartup/singlepagestartup/blob/199b62537d2416694c74763bced51e28a9c219ea/libs/modules/rbac/models/action/backend/app/api/src/lib/controller/startup/index.ts) наследует `../singlepage`. Ошибка наследования у Action не подтверждена. Подтверждённый дефект — пропущенные слои в перечисленных моделях. Причина пропуска и дефект генератора пока не установлены.

## Ожидаемое исправление

Для Controller и Service должна действовать единая структура из #108:

```text
controller/                     service/
├── index.ts                    ├── index.ts
├── singlepage/                 ├── singlepage/
│   └── index.ts                │   └── index.ts
└── startup/                    └── startup/
    └── index.ts                    └── index.ts
```

Базовый класс и его обработчики находятся в `singlepage/`. Startup наследует `../singlepage`. Корневой индекс экспортирует Startup. Bootstrap продолжает импортировать публичные `./controller` и `./service`; определения классов сохраняют `reflect-metadata` и `@injectable()`.

## Критерии готовности

- [ ] В CRM Step и Knowledge Chunk/Source Controller и Service разделены по этой структуре без изменения REST/CRUD-поведения.
- [ ] Проверены остальные backend модели и relations; найденные пропуски перечислены и исправлены либо связаны с отдельными issues.
- [ ] Через настоящий bootstrap/DI вызывается различимый Startup override; нет циклических импортов и прямых импортов Startup в bootstrap.
- [ ] Автоматическая проверка обнаруживает отсутствие слоёв и неверный публичный экспорт. Если есть шаблон генерации этих сущностей, он проверен на ту же структуру.
- [ ] Существующие проверки затронутых модулей проходят.

## Ссылки

Связанные задачи: [#108 — исходное требование](https://github.com/singlepagestartup/singlepagestartup/issues/108), [уточнение структуры](https://github.com/singlepagestartup/singlepagestartup/issues/108#issuecomment-3414316040), [#364 — отдельный пропуск у Blog Article Controller](https://github.com/singlepagestartup/singlepagestartup/issues/364). Исправление Article Controller остаётся в #364; эта задача охватывает дополнительные подтверждённые пропуски и проверку единообразия.

## Comments

На момент чтения комментариев к #365 нет.
