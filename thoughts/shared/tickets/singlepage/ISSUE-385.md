# Issue #385: Спроектировать журнал ошибок проекта в админке в стиле Vercel Runtime Logs

- URL: https://github.com/singlepagestartup/singlepagestartup/issues/385
- GitHub issue state: OPEN
- GitHub Project entry status: Research Needed (проверен 2026-12-20)
- GitHub Project: singlepagestartup (organization), #2
- Created: 2026-11-06T09:07:40Z
- Labels: `size:medium`

## Уточнение владельца при проверке исследования

В Admin V2 → Настройки нужна вкладка «Журнал». Любой действующий администратор панели видит все типы ошибок серверного логгера этой установки. Тип ошибки и RBAC Subject служат фильтрами списка. Для выбранной первой версии уровень записи фиксирован как `error`. Дополнительных уровней доступа нет. Исследование охватывает связь Request ID с автором, сохранённый стек, трассировку запроса и стоимость сбора. Ниже — исходное описание из GitHub, включая прежнюю формулировку доступа.

### Объём первой версии

Администратор открывает «Настройки → Журнал» и видит ошибки серверного логгера всех типов, начиная с последних. Точный поиск по `requestId` показывает записи одного запроса. Поиск по `subjectId` находит записи с подтверждённым автором. События без Subject или без Request ID доступны в общем списке. Карточка показывает имеющиеся диагностические поля, в том числе сохранённые позиции кода.

Прикладной журнал хранит ошибки **14 суток от времени события**. Просроченные записи исчезают из списка, поиска, карточки и сводки. Фоновая очистка физически удаляет их из хранилища и догоняет пропущенные запуски. Полная запись операций каждого запроса и сбор трасс OpenTelemetry отложены. Успешные запросы сами по себе не создают запись в этом журнале.

Ориентир нагрузки из исследования — 86,4 МБ записей в сутки, около 1,21 ГБ на диске за 14 суток при заданных допущениях. Индексы и служебные расходы хранилища учитываются отдельно.

#### Settings → Logs

- **Layout.** Use English throughout the log, including accessible names, validation messages, empty states and date controls. Use the project's shadcn/ui components for the table, badges, search input, select menus, range toggle, tabs, collapsible filters, right sheet and dropdown menu. Each error occupies one row with its UTC time, HTTP status, route and a short description. Show the technical event type alongside the description when space allows. Keep anonymous and background events visible.
- **Preview.** Show the log content on its own. Use Onest and the Living Focus palette. Highlight 5xx badges with Danger. Use lime with graphite text for the selected period and the active filter count. Group the time ranges above the chart. Place the text tabs **Events** and **By route** below the chart, with a single ID search field and a separate **Filters** button. On desktop, use a 32 px height for search, filters and the range selector. Leave 8 px between the search field and **Filters**. Give touch controls a 44 px target. Keep navigation, settings and demo clock controls outside the preview.
- **Time chart.** Open on the last hour, newest event first. Offer 24 hours and the full 14 days. The demo uses two-minute, one-hour and twelve-hour bars respectively. Stack **5xx**, **4xx** and **No status** in each bar. Use the Living Focus danger and neutral colors for the current theme. Show counts by group in the legend for the full filtered period and on hover or keyboard focus for each interval. Count matching events across all pages after applying search and filters. Selecting a bar narrows the rows to its interval and keeps the full chart in view. Clearing the selection restores the rows. Expiration removes the event from the count as well as the table.
- **Search.** Match a full UUID against `requestId` or verified `subjectId` in one search field. Default to the full retention window for an ID search and retain a period the administrator explicitly selected. The **Status**, **Request**, **Error** and **Event type** column headers have multi-select menus with counts. Start with all values checked. Unchecking 403 keeps every other status and records with no HTTP status. **500 + no status** keeps just those two groups. Apply the same filters to the chart, rows and route summary. Keep all column filters accessible through **Filters** on small screens. Group the route summary by route template and include the event count and most recent failure.
- **Event details.** The new preview opens the selected event in a right-hand Admin V2 sheet. The earlier centered dialog remains available for comparison. Show the timestamp, error type, cause, route, HTTP status, elapsed time, last recorded stage, request ID, caller, expiration time and source locations when available. For multiple errors with the same request ID, show one 24 px row per event in timestamp order. Align the timestamp, event type and description in shared columns. Keep the time and event type on one line. Use semibold text alone to identify the current row. When the list is 435 px wide or narrower, move the description into a tooltip on the event type. Hide fields that the event lacks. Keep **Suggested check** separate from the recorded facts. **Context** shows request links, route UUIDs and attachment metadata when present. **Locations** groups available file positions and codes by cause. **JSON** shows the allowed event fields. Closing the sheet preserves filters and scroll position. A pointer click leaves no row outline. Keyboard users return to the focused timestamp. Distinguish an empty result from an unavailable source. A missing event link explains the 14-day window.
- **Nested records.** Use the [Admin V2 form tabs](../../../../libs/shared/frontend/components/src/lib/singlepage/admin-v2/form/relations.tsx#L96-L198). **Relations → Subject** opens the verified caller. **Relations → Same request ID** lists errors for this request and lets the administrator open another event. Count only available sections and hide **Relations** when there are none. Each linked record opens in a [nested sheet](../../../../libs/shared/frontend/components/src/lib/singlepage/admin-v2/table-row/ClientComponent.tsx#L245-L323). Escape or the close button returns one level and preserves the parent tab. The path **Logs → Event → Subject → Identity** lets the administrator jump back to any open record or the list.
- **Filter by ID.** Match records in the same deployment and environment over the last 14 days. **Same request ID** requires the same nonempty `requestId`. **Same subject ID** requires a verified `subjectId` on each record and can span requests. Offer a filter only when another event matches. Show one action directly or group both under **Filter by ID**. Counts include the current event. Selecting a filter clears prior filters and opens the complete result. A shared trace, route or timestamp cannot establish a request match.
- **Event types.** Include `api.error`, `runtime.error`, `api.telegram.unavailable` and `consistency.renew.exhausted`. Keep the original request ID on a failed Telegram alert. Show the top-level code and attempt count on a failed subscription renewal. Neither event has its own HTTP status or subject ID.
- **Requested by.** Show the full verified subject UUID in a compact shadcn outline button. Match the border and text color of **Filters**, use the sheet background and set the desktop height to 24 px. Match the font size of the adjacent elapsed time and stage. The UUID is the only visible button content. Activating it opens the existing Admin V2 RBAC Subject form in a nested sheet at **Relations → Identities**. Read the associations for that subject when the form opens. Selecting one opens the Admin V2 Identity form by the association’s `identityId`. **Details**, **Roles** and the other Subject tabs stay available. Back returns to the same relation tab, then to the event with its original log filters and time interval. If the subject has been deleted, show the original UUID and a record-unavailable state. Use **Filter by ID → Same subject ID** to filter the log by caller. Show the recorded actor label for anonymous, operator and unverified callers. Omit the field when the event has no actor. A path parameter or another event in the same request cannot supply the caller. [Existing subject navigation](../../../../libs/modules/rbac/frontend/component/src/lib/admin-v2/overview/subject/admin-v2-form/ClientComponent.tsx)
- **Last recorded stage.** Read the event's optional `operation.stage`. The chat message handler sets `chat.access` on entry, then writes markers such as `message.parse` and `message.persist` before the corresponding work. The exception filter includes the current operation in `api.error`. Show the recorded value verbatim when present. Omit the row otherwise. This identifies the last marked step the handler entered. The marker alone does not establish completion or the root cause. [Chat message handler](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/social-module/profile/find-by-id/chat/find-by-id/message/create/index.ts) · [Error event](../../../../libs/shared/backend/api/src/lib/filters/exception/diagnostics.ts)

#### Автоматическая очистка

Предлагаемое расписание — каждые пять минут через штатный Agent. Запись становится недоступной во всех чтениях ровно в `occurredAt + 14 суток` по UTC. Задержка доставки и повторная обработка сохраняют исходное время события. Сборщик пропускает поступившие с опозданием записи, у которых срок уже истёк.

Обработчик удаляет просроченные строки небольшими транзакциями, начиная с самых старых. На следующем запуске он продолжает по оставшимся строкам. Для ориентира в одну ошибку в секунду за пять минут истекают примерно 300 записей. Партия в 500 строк и возможность обработать несколько партий в пределах бюджета запуска дают запас для восстановления после паузы. В проверку входят точная граница срока, повтор и параллельный запуск, просроченное событие после повтора доставки, рост и последующее сокращение очереди после простоя. Следить за очисткой можно по времени последнего успешного запуска и возрасту самой старой просроченной записи.

Задача Agent работает только с прикладным журналом. Для общего системного журнала узла действует ротация оператора. Аналоги в SPS — [жизненный цикл задач Agent](../../../../libs/modules/agent/models/agent/README.md#scheduled-run-lifecycle) и [порционное удаление в RBAC Action](../../../../libs/modules/rbac/models/action/backend/app/api/src/lib/repository.ts).

## Problem to solve

Спроектировать в админке read-only экран «Ошибки проекта». Сегодня оператор ищет инцидент по SSH в системном журнале. Администратору проекта нужны сводка и поиск по `requestId`, в том числе когда Telegram недоступен. Результат этой задачи — макеты, контракт доступа и план проверки. Реализация экрана пойдёт отдельной задачей.

## Key details

### Сценарий администратора

1. Выбрать период и увидеть, какие маршруты падают, сколько раз и когда произошёл последний сбой. Фильтры: маршрут, HTTP-статус и категория.
2. Вставить `requestId` из ответа API и открыть карточку события: время, метод, шаблон маршрута, этап операции и разрешённые сведения о причине. Определить, какие связанные события одного `traceId` можно показать в границах этого проекта.
3. Ориентир — [Vercel Runtime Logs](https://vercel.com/docs/logs/runtime): плотная таблица с временными метками и бейджами, фильтры и боковая панель деталей. Использовать существующие компоненты SPS/shadcn. Предусмотреть пустой результат, истёкший срок хранения и отсутствие доступа.

## Implementation notes

### Безопасность и эксплуатация

- Определить, как сервер устанавливает проект события. Запись без подтверждённой принадлежности не показывать. Каждый запрос, включая сводку, поиск по ID и переход к связанному событию, проверяет аутентифицированного RBAC Subject, отдельное разрешение на диагностику и границы проекта. Ни `requestId`, ни `traceId` не дают права доступа.
- Сравнить два этапа: агрегированная сводка и просмотр отдельной записи из закрытого хранилища разрешённых полей. Зафиксировать, кому видны идентификаторы и позиции в исходном коде. Исключить тела запросов, файлы, cookies, токены, SQL-параметры и произвольный текст исключений.
- Не давать веб-приложению доступ к Docker socket, shell, системному журналу или произвольным файлам сервера. Предложить аудит просмотров, сроки хранения, ограничение диапазона дат, пагинацию и ограничения на частоту запросов. Недоступность панели или её хранилища не должна блокировать API.

### Критерии готовности проекта

- Макет показывает путь от сводки до отдельного события и фиксирует набор полей на каждом экране.
- Описаны источник событий, привязка к проекту, RBAC-методы, пределы запросов и порядок удаления данных. Определено, что входит в первую версию.
- В плане проверок: разрешённый администратор, пользователь без права, администратор другого проекта с известным ID, событие без проекта, отсутствие утечек через счётчики или ответы поиска.

## References

- Основа: [#332](https://github.com/singlepagestartup/singlepagestartup/pull/332) и [инструкция по серверным инцидентам](https://github.com/singlepagestartup/singlepagestartup/blob/main/tools/deployer/README.md#finding-an-api-error).

## Comments

На момент получения задачи 2026-12-20 комментариев нет.
