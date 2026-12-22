---
issue_number: 481
issue_title: "Согласовать основную область страницы и структуру frontend-компонентов SPS"
start_date: 2026-12-20T19:18:44Z
plan_file: thoughts/shared/plans/singlepage/ISSUE-481.md
status: complete
completed_date: 2026-12-22
---

# Implementation Progress: ISSUE-481

**Started**: 2026-12-20
**Plan**: `thoughts/shared/plans/singlepage/ISSUE-481.md`

## Phase Progress

### Доработки по рецензии 22 декабря

- [x] Сверены актуальные правила SDK и клиентских входов Admin V2 с main.
- [x] Удалён интерфейс снятого продукта. Общие формы и чаты проверены отдельно.
- [x] В `content-default` перенесены четыре сохранённых блока. После повторного импорта их ID и содержимое совпадают. Восемь устаревших страниц сняты, девятая сохраняет текст об обработке материалов по адресу `/materials-processing`.
- [x] В правилах разработки и Code Review закреплены обязательная проверка `main` в Layout, назначение секций и слотов и структура вариантов.
- [x] Повторная проверка и обновление [PR #555](https://github.com/singlepagestartup/singlepagestartup/pull/555). На базе `008af45438` все три аудита frontend и SDK прошли, Host и Storybook собрались, пройдены 153 проверки в Chromium и 14 историй Storybook. [Свежие результаты и ограничения](../../processes/singlepage/ISSUE-481.md#итог-рецензии-от-22-декабря-2026-года) приведены отдельно от прежних прогонов.

### Phase 1: Контракт архитектуры, baseline и критерии приёмки

- [x] Started: 2026-12-20T19:18:44Z
- [x] Completed: 2026-12-20T19:23:56Z
- [x] Automated verification: PASSED

**Notes**: Контракт, Code Review и автоматические проверки согласованы. Nx graph — 46 проектов без циклов. Пять прежних backend нарушений порядка зависимостей подтверждены сравнением с исходной ревизией. Проверка структуры frontend — 12 603 файла, 2 590 зарегистрированных директорий, 0 нарушений и кандидатов на ручную трассировку.

### Phase 2: Studio перед production

- [x] Started: 2026-12-20T19:23:56Z
- [x] Completed: 2026-12-20T19:51:00Z
- [ ] Automated verification: проверено, прежний blocker `studio:validate` сохраняется

**Notes**: Studio: разделены 94 клиентских варианта, добавлены шесть отсутствовавших native model projections. Typecheck, проверки манивеста и design system прошли, 160 тестов design system и 380 presentation тестов успешны. Storybook build успешен. 14 Storybook stories открыты в Chromium; публичный website Layout содержит одну основную область, независимые preview записей остаются секциями внутри редактора. Общий `studio:validate` сохраняет 11 исходных дубликатов правил, совпадающих с baseline.

### Phase 3: Shared readers, генератор и воспроизводимый аудит

- [x] Started: 2026-12-20T19:23:56Z
- [x] Completed: 2026-12-20T19:51:00Z
- [x] Automated verification: PASSED

**Notes**: Shared unit — 51 suite, 302 теста; generator — 22 suites, 300 тестов; проверяющие tools — 28 тестов. Все успешно. Generator поддерживает attach/detach существующего и нового layout файлов, собственные SDK aliases и Startup overrides.

### Phase 4: Основная область Host Page и Widgets

- [x] Started: 2026-12-20T19:36:22Z
- [x] Completed: 2026-12-20T19:51:00Z
- [x] Automated verification: PASSED

**Notes**: Host Layout создаёт центральный main; четыре Widget используют section, Website Builder default — section, 404 fallback — main. Проверки Page composition покрывают пустую, скрытую и множественную конфигурацию, нейтральную Startup-композицию и fallback. В Chromium проверены RU/EN главная и кабинет, справка, скрытая связь, ноль, один и два Layout, fallback 404, авторизация и кошелёк. Lighthouse accessibility 98→100 на обеих локалях при сравнении единственного тега Layout с исходным `div`; проверка `landmark-one-main` 0→1. Код восстановлен после сравнительной проверки.

### Phase 5: Массовая нормализация действующих вариантов и SDK imports

- [x] Started: 2026-12-20T19:36:22Z
- [x] Completed: 2026-12-20T19:51:00Z
- [x] Automated verification: PASSED

**Notes**: 368 direct views выделены и 409 spread wrappers уточнены; 417 вложенных вызовов SPS получили client runtime. 176 межсущностных SDK aliases исправлено и два Social bindings направлены в owning SDK. 743 wrappers очищены от лишних reader bindings, 322 row ClientComponents memoized, 161 Admin V2 row возвращает promise своего действия, пять data-module атрибутов исправлены. ESLint workspace — 0 ошибок, 7 warnings. Frontend structure и SDK checker — 0 нарушений. Финальный review выявил 192 прямых index keys и 99 fallback-ключей в административных таблицах. Все 291 приведены к record ID, также исправлены 81 других компонентов со списками SDK-записей и два шаблона model tables. Поведенческий тест Order сохраняет введённое значение у своей записи после перестановки строк. Checker выявляет позиционные ключи в admin table rows. Повторный набор таблиц — 17 suites, 58 tests, генератор — 22 suites, 300 tests.

### Phase 6: Специализированные readers, реестры и конкретные дефекты

- [x] Started: 2026-12-20T19:36:22Z
- [x] Completed: 2026-12-20T20:08:35Z
- [x] Automated verification: PASSED

**Notes**: 181 dispatcher guard; 40 selectable keys added, one extra Blog key removed (legacy hidden Markdown retained). 69 SDK-read entries reviewed in research `ISSUE-481-read-closure.tsv`; shared pass-through, widget readers, Identity owning variant, read-only relations + generated catalog updated. Social SDK focused 3 tests pass; OrdersToProducts focused 4 tests pass (quantity/cache/principal/legacy topic invalidation); canonical read-only scoped tests pass. Две устаревшие записи Blog/RBAC заменены через owning SDK в localhost:5468/sps-lite-7, scope dump/seed по одному id, readback: ID и данные кроме variant/updatedAt сохранены. `content-project-context` удалён в #442, вновь появился в #48b76d7612; владелец потребовал удалить старый компонент и его неиспользуемые записи. Привязка Page→Host Widget общая для девяти блоков. Владелец подтвердил полное удаление неиспользуемого старого блока. 45 точных SDK reference checks подтвердили исключительное владение всех 22 records, удалённых ранее в `a956bca8f7`. 22 записи удалены через owning SDK, отсутствие подтверждено exact readback и 8 scoped стандартными dumps (0 записей в каждом). Снимки соответствующих 22 records удалены. Общий Host Widget, Page, Page relation и восемь оставшихся external links сверены без изменений. Private before backup сохранён в `/tmp/issue481-retired-delete-backup.json` (0600).

### Phase 7: Сквозная верификация, Startup, downstream и Code Review

- [x] Started: 2026-12-20T19:51:00Z
- [x] Completed: 2026-12-20T22:57:37Z
- [x] Automated verification: целевые проверки PASSED, три унаследованных сбоя глобальных команд зафиксированы

**Notes**: Shared, generator и проверки tools прошли. Полный unit scoped прогон дал 5 347 успешных тестов и шесть сбоев. Соответствующие Host/RBAC/Agent suites повторены успешно после двух исправлений ожиданий, одного исправления входной точки теста и устранения влияния тайм-аутов. Storybook собран, 14 stories проверены в Chromium. Полный integration scoped прогон дал 414 успешных тестов, 18 сбоев и 6 пропусков. Повторный последовательный прогон восстановил 17 сбоев (Billing 1, RBAC 15, API 1). Оставшийся API commerce-checkout воспроизводится на исходном коде: при ошибке почтового наблюдателя reservationStatus сохраняется `held` вместо `released`. Исходные версии 55 runtime-файлов временно проверены и текущие файлы восстановлены побайтно. Остатки одной тестовой покупки (2 Subjects, 1 Order, 9 owning records с точным UUID fixture) удалены штатными сервисами/cleanup, отсутствие проверено. Authentication browser — 5/5, Wallet deposit browser — 1/1 на первом полном прогоне. Повтор на холодном Host встретил timeout страницы кошельков на фоне ошибок Redis. На прогретом сервере все проверки платежа и уведомления прошли, а дополнительная проверка admin relation обнаружила, что HTTP collection выдаёт metadata-only rows. Отдельный сценарий `test:browser:admin-order-table` — 1/1: два временных заказа, точный поиск по ID, связь Products, один ID в collection, правильный orderId в последующем detail и отсутствие посторонней строки в DOM. Cleanup обоих заказов, продукта, связей и test credentials завершён. Lighthouse RU/EN 98→100 и landmark 0→1 в изолированном сравнении тега Layout; чистка гостевых записей пройдена. После корректировки React keys `check:frontend-components`, `check:sdk-imports`, code placement и 29 tools tests прошли, новый порядок строк проверен поведенческим тестом. Повторный generator и 58 table tests прошли, целевой ESLint на 376 изменённых source/test paths прошёл. Финальный `npm run host:build` запущен 21:22 UTC (лог `/tmp/issue481-host-build-final.log`). На 21:59 стадия compile продолжается; worker использует CPU и формирует серверные файлы. Машина с 18 GiB RAM совместно выполняет другие проверки, swap превышает 30 GiB. API tsc на итоговом backend-коде успешно завершился 22:16 UTC. Финальный Host tsc выявил 159 TS7030 у новых onDelete callbacks, ошибка исправлена явным guard-return в 159 компонентах и двух шаблонах. Сборка прежней ревизии отменена. Повторный Host tsc завершился успешно 22:36 UTC. API tsc также успешно завершился на итоговом backend-коде. После исправления все 13 затронутых generator tests и 58 table tests прошли, checks структуры, SDK и code placement успешны. Повторный штатный Host build с `SPS_HOST_WEBPACK_CACHE=false`, `SPS_HOST_BUILD_CPUS=1` завершился успешно 22:43:51 UTC (NX duration 5m28s, webpack 92s, TypeScript 3.8min, 8/8 static pages). Общая команда lint сохраняет пять исходных backend dependency findings; `studio:validate` — 11 исходных дубликатов правил.

## Incident Log

> Read this section FIRST before starting any implementation work.
> Parallel agents: check here for known pitfalls before debugging independently.

<!-- incident-count: 14 -->

### Incident 1 — Bun shim после npm ci

- **Occurrences**: 1
- **Stage**: Phase 1
- **Symptom**: npm 12.2.2 оставил scripts blocked; `node_modules/.bin/bun` не запускался.
- **Root Cause**: Установочный скрипт Bun 1.4.5 не был выполнен автоматически.
- **Fix**: Проверен пакет и запущен его штатный `node node_modules/bun/install.js`; версия 1.4.5 подтверждена. Lockfile не менялся.
- **Reusable Pattern**: После npm ci проверить используемые runtime binaries до запуска Nx/Studio.

### Incident 2 — Дискриминированные props на границе reader

- **Occurrences**: 1
- **Stage**: Phase 3/7
- **Symptom**: Первый Host tsc: TS2769 в двух ветках admin-v2 form reader после удаления bindings.
- **Root Cause**: Обобщённый Omit потерял связь isServer и onSubmit.
- **Fix**: Явно сформирован typed union по наличию onSubmit в клиентском reader; повторный tsc в работе.
- **Reusable Pattern**: При отбрасывании SDK bindings сохранять дискриминированный контракт public UI callbacks.

### Incident 3 — Старые ключи Widget возвращены dump

- **Occurrences**: 1
- **Stage**: Phase 6
- **Symptom**: Три старых ключа найдены и в снимках, и в настроенной development DB.
- **Root Cause**: Два card renderer переименованы в 0289b6b867, а content-project-context и его дочерние records удалены в #442, но последующий 48b76d7612 снова выгрузил их.
- **Fix**: Два card записи адресно обновлены через owning SDK; стандартный dump/seed по одной записи и readback успешны. Подготовленный manifest скрытия Page link отменён до apply, потому что Host Widget содержит 9 внешних связей. По просьбе владельца старый блок удаляется отдельно, общая привязка сохранена.
- **Reusable Pattern**: Перед удалением сверять graph на уровне owning association, а не только Page, и сравнивать исторические удалённые records с текущими ссылками.

### Incident 4 — API typecheck на текущем Node/TS

- **Occurrences**: 1
- **Stage**: Phase 7
- **Symptom**: Две ошибки в прежних неизменённых строках: BodyInit и unknown response.json().
- **Root Cause**: Type declarations текущего окружения для API не включают BodyInit, fetch JSON типизирован как unknown.
- **Fix**: Локальные аннотации RequestInit["body"] и явный существующий ITelegramApiResponse contract; повторный API tsc pass, runtime logic сохранена.
- **Reusable Pattern**: В API использовать request/response types поддерживаемого runtime и явно обозначать форму JSON.

### Incident 5 — Generator attach/detach и новые границы

- **Occurrences**: 1
- **Stage**: Phase 3/7
- **Symptom**: Первый generator target: 4 сбоя в service registries, relation/model generators.
- **Root Cause**: Кодогенератор искал JSX marker в Component.tsx после выделения ClientComponent.tsx.
- **Fix**: Attach/detach разрешают текущий файл с composition marker, поддерживают старую структуру, новая генерируемая client callback получает isServer={false}. Итог: 22 suites, 300 tests pass.
- **Reusable Pattern**: Проверять изменение шаблона через generate, attach и detach в существующем и новом варианте.

### Incident 6 — Неполный Studio catalog

- **Occurrences**: 1
- **Stage**: Phase 2/7
- **Symptom**: Первый Studio validate нашёл 12 отсутствующих layer directories шести действующих моделей. Следующие проверки выявили отсутствие public entries, устаревшие schema fixtures, три story discriminators и корни без owning attributes.
- **Root Cause**: Инвентаризация backend модели успела измениться, Studio каталог и schema parser не учитывали новые модели и namespace alias PostgreSQL.
- **Fix**: Шесть model entries созданы штатным scaffold, inventory повторно генерируется без изменений. Parser определяет фактический pg namespace и numeric mode, допустимые fixture поля актуализированы. Три stories используют literal variant; DOM metadata генерируется со статическим owner, model-inspection 75/75.
- **Reusable Pattern**: Сверять полную инвентаризацию, typed props, metadata roots и Loading stories при добавлении native model.

### Incident 7 — Unit scope требует локальную конфигурацию

- **Occurrences**: 1
- **Stage**: Phase 7
- **Symptom**: Первый test:unit:scoped получил missing DATABASE_USERNAME/PASSWORD; отдельные unit suites инициализируют DB provider.
- **Root Cause**: В текущем checkout нет apps/api/.env.
- **Fix**: Повторный запуск с настроенным dev env из исходного sps-lite через Node --env-file, секреты не копировались. Фактический DB localhost:5468/sps-lite-7.
- **Reusable Pattern**: Перед запуском модульных и интеграционных тестов проверять фактическое соединение и конфигурацию. Не выводить credentials.

### Incident 8 — Параллельные прогоны на общей development DB

- **Occurrences**: 1
- **Stage**: Phase 7
- **Symptom**: Integration scoped выявил 18 сбоев, включая PostgreSQL deadlock, 20-секундные тайм-ауты и ошибки ожидаемых rollback. Один timeout оставил fixture purchase.
- **Root Cause**: Jest запускал несколько DB suites одновременно внутри последовательного Nx project target. 17 случаев успешно прошли при одном Jest worker, включая Billing и RBAC. Ещё один случай воспроизводится независимо.
- **Fix**: Повторные scoped suites с `--runInBand`; для commerce fixture точное владение подтверждено по UUID, данным и времени создания. 2 Subjects, 1 Order и 9 owning records удалены согласно предусмотренному cleanup; readback успешен.
- **Reusable Pattern**: Для DB-backed повторов ограничивать также workers внутри Jest. При сбое cleanup восстанавливать только точный временный graph по идентификаторам и проверять отсутствие всех его корней.

### Incident 9 — Исходный API commerce-checkout

- **Occurrences**: 1
- **Stage**: Phase 7
- **Symptom**: `apps/api/specs/integration/commerce-checkout.integration.spec.ts:430` ожидает `released`, получает `held` при ошибке observer.
- **Root Cause**: Сбой воспроизведён на той же development DB, Bun 1.4.5 и исходных версиях 55 runtime sources из `origin/main`. Проверенное изменение #481 не является причиной.
- **Fix**: Результат исходного и актуального прогона зарегистрирован отдельно. Все 55 текущих файлов восстановлены с проверкой содержимого.
- **Reusable Pattern**: При повторе интеграционных тестов в явном PATH использовать установленный Bun из `node_modules/.bin`; сравнивать аналогичное поведение на исходном коде и данных.

### Incident 10 — Ключи строк административных таблиц

- **Occurrences**: 1
- **Stage**: Phase 7
- **Symptom**: В `admin/table` и `admin-v2/table` найдены 192 прямых `key={index}` и 99 fallback по index при отсутствии ID. После перестановки записей React может связать локальное состояние с другой строкой.
- **Root Cause**: Шаблоны моделей закрепляли позиционный ключ, а предыдущий file-role аудит проверял memoized rows и явные props без анализа ключей в родительской таблице.
- **Fix**: Все 291 административная таблица использует `entity.id`; проверены остальные списки persisted records, исправлены два шаблона. `admin-row-index-key` проверяет index и fallback, BDD order table сохраняет draft у соответствующего ID при перестановке, успешно.
- **Reusable Pattern**: Проверять producer ключа в родительской таблице вместе с memoized row и callback. В тесте менять порядок записей и наблюдать, кому принадлежит локальное состояние.

### Incident 11 — Collection metadata и браузерная проверка admin relation

- **Occurrences**: 1
- **Stage**: Phase 7
- **Symptom**: Первая проверка ответа коллекции `orders-to-products` ошибочно ожидала owning `orderId` в каждом HTTP row. Возвращался один корректный ID без detail fields.
- **Root Cause**: REST collection возвращает `metadataOnly: true` и ID, затем реальный SDK читает индивидуальную запись через detail endpoint. Это действующий контракт доступа и гидратации.
- **Fix**: Отдельный browser сценарий с двумя временными заказами проверяет точный ID коллекции, последующий запрос detail и его `orderId`, затем фактически видимую строку. Сценарий успешно завершился. Оба заказа и все их тестовые записи удалены через owning SDK и проверены.
- **Reusable Pattern**: Проверять metadata collection и реальные detail requests отдельно, затем сверять hydrated UI. Не ожидать приватные detail fields в collection response.

### Incident 12 — Полный return path в callback удаления

- **Occurrences**: 1
- **Stage**: Phase 7
- **Symptom**: Финальный Host tsc показал 159 TS7030. При отсутствии `data.id` обработчик с возвращаемым promise оставлял неявную ветку без return.
- **Root Cause**: Нормализация async row callbacks сохраняла результат SDK mutation, но `noImplicitReturns` требует явного завершения условного пути. Unit-тесты исполняют JavaScript без этого typecheck.
- **Fix**: Явный guard `if (!props.data?.id) return undefined;` и возврат promise по ID в 159 компонентах и двух генераторных шаблонах. Синтаксическая проверка 161 файла успешна. Прежняя webpack-компиляция остановлена, так как её исходная ревизия изменилась. Итоговый Host tsc успешно завершился 22:36 UTC.
- **Reusable Pattern**: При переходе от void mutation к ожидаемому promise обязательно проверять тип всех условных return paths до долгой production build.

### Incident 13 — Совмещение с #196

- **Occurrences**: 1
- **Stage**: Phase 7
- **Symptom**: После успешной проверки реализации текущий `origin/main` изменился, rebase выявил 85 конфликтов.
- **Root Cause**: #196 добавил метаданные визуального редактора на те же представления, которые #481 разделил на отдельные файлы.
- **Fix**: После сборки исходной ревизии в `origin/main` вошёл #196 (`7948db7c97`, PR #553). Коммиты #481 перенесены на новую базу без пяти несвязанных документов из локального main. Разрешены 85 пересечений, объединены метаданные редактируемых записей, административные readers и разделённые ClientComponent. Проверены все конфликтные изменения и автоматически объединённые пересечения. Общие аудиты: frontend — 12 617 источников, 2 590 вариантов, 0 нарушений и кандидатов на трассировку; record attributes — 7 254 файла, 1 239 размеченных элементов, 1 734 admin bindings, 0 нарушений; SDK — 25 686 источников, 0 нарушений. Проверка размещения, 35 engineering tool tests, typecheck Host/API/Studio, 44 Host tests, 26 shared editor tests, 89 RBAC tests, 8 generator tests и 102 Studio/Framework tests прошли.
- **Reusable Pattern**: Переносить метаданные владельца к фактическому JSX после разделения файла, сверять ID с owning entity при каждом варианте рендера; повторять оба структурных аудита и тесты редактора.

### Incident 14 — Расхождение схемы подключённой dev-базы

- **Occurrences**: 1
- **Stage**: Phase 7
- **Symptom**: Повтор DB-backed сценария #196 с собственным API остановлен проверкой Consistency на `public.sps_f_s_file`. Read-only диагностика подключённой БД `sps-lite-7` показала дополнительное зарегистрированное поле `title` у модели File из параллельной работы, отсутствующее в схеме текущего `origin/main`. API на порту 4000 работает, но стандартный scenario helper отказался от его использования, поскольку `/api/http-cache/clear` возвращает 404. Регистрация, общая БД и чужие процессы оставлены без изменений. Это ограничивает повтор DB-backed проверок после rebase. Успешные браузерные результаты исходной реализации зафиксированы отдельно.
- **Root Cause**: Схема общей dev-базы опережает исходники проверяемой ветки по одному полю.
- **Fix**: Выполнена read-only диагностика; повторные API-сценарии остаются заблокированы до согласования схемы.
- **Reusable Pattern**: Перед повтором browser/DB checks сверить регистрацию Consistency с текущим checkout; сохранять миграции и регистрацию параллельных задач.

## Summary

### Changes Made

- Все семь согласованных этапов реализованы. Layout создаёт центральный `main`; Widget сохраняет семантику собственного содержания. Контракт, генератор, Studio, readers, компоненты и SDK imports согласованы. 291 административная таблица использует стабильный ID записи в качестве ключа строки.
- В development DB подтверждены две адресные замены устаревших Widget variants и полное удаление 22 записей снятого demo-блока с сохранением общего размещения и восьми других связей.
- Итоговая production-сборка Host, Host/API typechecks, 29 tools tests, 300 generator tests и повтор 13 затронутых тестов, 58 table tests, 14 Studio stories и семь браузерных сценариев подтверждены. Lighthouse accessibility 100/100 на RU/EN против 98/100 при историческом теге Layout.
- Глобальные команды сохраняют пять исходных нарушений зависимостей backend, 11 исходных дубликатов правил и один исходный сбой commerce-checkout. Все эти ошибки воспроизведены и отделены от результата #481.

- После сборки исходной ревизии в `origin/main` вошёл #196 (`7948db7c97`, PR #553). Коммиты #481 перенесены на новую базу без пяти несвязанных документов из локального main. Разрешены 85 пересечений, объединены метаданные редактируемых записей, административные readers и разделённые ClientComponent. Проверены все конфликтные изменения и автоматически объединённые пересечения. Общие аудиты: frontend — 12 617 источников, 2 590 вариантов, 0 нарушений и кандидатов на трассировку; record attributes — 7 254 файла, 1 239 размеченных элементов, 1 734 admin bindings, 0 нарушений; SDK — 25 686 источников, 0 нарушений. Проверка размещения, 35 engineering tool tests, typecheck Host/API/Studio, 44 Host tests, 26 shared editor tests, 89 RBAC tests, 8 generator tests и 102 Studio/Framework tests прошли.
- Повтор DB-backed сценария #196 с собственным API остановлен проверкой Consistency на `public.sps_f_s_file`. Read-only диагностика подключённой БД `sps-lite-7` показала дополнительное зарегистрированное поле `title` у модели File из параллельной работы, отсутствующее в схеме текущего `origin/main`. API на порту 4000 работает, но стандартный scenario helper отказался от его использования, поскольку `/api/http-cache/clear` возвращает 404. Регистрация, общая БД и чужие процессы оставлены без изменений. Это ограничивает повтор DB-backed проверок после rebase. Успешные браузерные результаты исходной реализации зафиксированы отдельно.

- После переноса на актуальный `origin/main` повторные Host production build (3m39s, Webpack 86s, TypeScript 2.1min, 8/8 static pages), Storybook production build (17s) и ESLint на 231 пересекающемся исходнике завершились успешно. Отдельная браузерная проверка собранного Host на 3100 с доступным dev API на 4000 прошла (24 assertions): RU mobile и EN desktop имеют ровно один `main`, `data-sps-page`, фактический ID Layout совпадает с записью owning SDK, отсутствуют вложенные main, 404 имеет собственный landmark. Новых тестовых Subject по наблюдаемым ответам сессии не создано. Все семь браузерных сценариев #481 ранее прошли с парой Host/API исходной реализации. Повтор DB-backed сценария #196 с собственным API остаётся заблокирован расхождением локальной регистрации File.

- 22 декабря: объединены обновления `main` до `008af45438`, сохранены оба режима административных таблиц и семантика страниц. 119 исходных конфликтов разрешены, шесть файлов исследования перемещены по новой схеме #267, проверка `thoughts` прошла. Зависимости установлены по обновлённому lockfile, сборки Host (5m13s) и Storybook (13.4s), TypeScript API/Studio и целевые тесты успешны. SDK аудит содержит одну прежнюю позицию Store, module dependencies — четыре прежних нарушения и четыре цикла из актуального main.

### Pull Request

- [x] PR created: [#555](https://github.com/singlepagestartup/singlepagestartup/pull/555)
- [x] PR number: 555
- Initial implementation commit: `fd077e42f316092e8a06a47c6ab6067b3497835d`
- Base: `008af4543839f60b6a88bd47a04a79ba478b2082`
- [x] PR marked ready for review, mergeable.
- [x] Project status `Code Review` verified by the standard submission helper.

### Final Status

- [x] All phases completed
- [ ] All automated verification passed. The repository-wide module and Studio checks still report inherited failures. The full integration suite was not repeated for this revision.
- [x] Issue submitted for Code Review: [comment](https://github.com/singlepagestartup/singlepagestartup/issues/481#issuecomment-7896255301)

---

**Last updated**: 2026-12-22T20:17:33Z
