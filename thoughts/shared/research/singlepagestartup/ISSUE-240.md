---
date: 2026-12-19T20:37:08Z
researcher: flakecode
git_commit: 1a3b0c5a60accebd568140fa599ee9e69947378d
branch: main
repository: singlepagestartup
topic: "Fix scoped test lanes: scenario specs in the unit lane, unwired shared backend specs, env-dependent MCP test, scenario runner leaks"
tags: [research, codebase, testing, nx, jest, api, mcp, scenario]
status: complete
last_updated: 2026-12-19
last_updated_by: flakecode
---

# Research: запуск тестов фреймворка в #240

- **Date**: 2026-12-19
- **Researcher**: flakecode
- **Git Commit**: `1a3b0c5a60accebd568140fa599ee9e69947378d`
- **Branch**: `main`
- **Repository**: singlepagestartup

## Research Question

Какие замечания [#240](https://github.com/singlepagestartup/singlepagestartup/issues/240) ещё актуальны? Какие файлы фактически выбирают Nx и Jest, когда сценариям нужны настройки проекта и что происходит при ошибке?

## Summary

Успех `npm run test:unit:scoped` подтверждает результат для заданного списка из 23 проектов. В их конфигурациях Jest находит **699 файлов**. Ещё **144 файла** находятся за пределами списка. Из них **101 файл в `libs/`**, 21 в приложениях MCP и Telegram, 22 в генераторе SPS. При отдельном запуске в 143 из этих файлов прошли 1 626 тестов. В последнем файле тест явно отключён.

| Пункт #240                                 | Состояние на исследованной ревизии                                                                                                                                    |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Сценарии попадают в модульные тесты API | Исправлено. Выборки API содержат 6 модульных, 9 интеграционных и 30 сценарных файлов. Пересечений нет.                                                                |
| 2. Пропущенные библиотеки                  | Частично исправлено. У `@sps/backend-utils` появилась цель `jest:test`, но общая команда её не вызывает. Из 37 конфигураций в `libs/` выбрана 21.                     |
| 3. Адрес API в тесте MCP                   | В проверке загрузки файла больше нет фиксированного `localhost`. Тест и код используют `API_SERVICE_URL`.                                                             |
| 4. Сценарии после сбоя                     | Скрипт запускает Bun напрямую. Проверка настроек всё ещё следует за запуском сервера. Время ожидания завершения Jest и остановки API не ограничено на уровне скрипта. |
| 5. Выбор одного файла                      | Команда `test:file` из корня завершается с кодом 1 до Jest. Исторический обходной путь с `--testFile=…` сейчас выбирает весь проект MCP.                              |

## Detailed Findings

### Как формируется набор тестов

`package.json:30-40` задаёт команды. Nx находит у выбранных проектов одноимённую цель. Для `jest:test` общая настройка в `nx.json:69-84` запускает Jest с `{projectRoot}/jest.config.ts`, `--passWithNoTests` и `--maxWorkers=2`. Плагин `@nx/jest/plugin` ограничен каталогом `libs/modules/knowledge` (`nx.json:94-104`). Наличие файла конфигурации само по себе не даёт остальным проектам цель Nx.

| Расположение               | Проектов с конфигурацией | Файлов Jest | Из них в `test:unit:scoped` |
| -------------------------- | -----------------------: | ----------: | --------------------------: |
| `libs/` с целью и в списке |                       21 |         670 |                         670 |
| `libs/` с целью вне списка |                        8 |          86 |                           0 |
| `libs/` без цели           |                        8 |          15 |                           0 |
| API и Host                 |                        2 |          29 |                          29 |
| MCP и Telegram             |                        2 |          21 |                           0 |
| Генератор SPS              |                        1 |          22 |                           0 |
| **Всего**                  |                   **42** |     **843** |                     **699** |

Все 15 бизнес-модулей перечислены в обеих командах, `unit` и `integration`. У `@sps/analytic` и `@sps/startup` Jest не находит модульных тестов и возвращает код 0 из-за `--passWithNoTests`. Тесты проектных расширений могут находиться внутри других модулей, например `libs/modules/ecommerce/models/product/sdk/client/src/lib/startup/index.spec.ts:9-24`.

**Проекты вне общей команды**

Для каждого каталога указана строка `project.json` с целью `jest:test` или с началом блока `targets`, если цели нет. Число файлов даёт Jest `--listTests`.

| Каталог                               | Цель `jest:test` | Файлов |
| ------------------------------------- | ---------------- | -----: |
| `libs/middlewares`                    | есть, строка 8   |     16 |
| `libs/providers/kv`                   | есть, строка 8   |      2 |
| `libs/shared/backend/api`             | есть, строка 10  |     18 |
| `libs/shared/backend/utils`           | есть, строка 10  |     20 |
| `libs/shared/frontend/client/hooks`   | есть, строка 10  |      0 |
| `libs/shared/frontend/client/pdf`     | есть, строка 19  |      3 |
| `libs/shared/third-parties`           | есть, строка 9   |      7 |
| `libs/shared/utils`                   | есть, строка 10  |     20 |
| `libs/providers/db`                   | нет, строка 7    |      0 |
| `libs/providers/file-storage`         | нет, строка 6    |      2 |
| `libs/shared/backend/database/config` | нет, строка 7    |      3 |
| `libs/shared/configuration`           | нет, строка 7    |      0 |
| `libs/shared/frontend/server/utils`   | нет, строка 7    |      1 |
| `libs/shared/ui/aceternity`           | нет, строка 7    |      0 |
| `libs/shared/ui/adapter`              | нет, строка 7    |      7 |
| `libs/shared/ui/shadcn`               | нет, строка 7    |      2 |
| `apps/mcp`                            | есть, строка 37  |     15 |
| `apps/telegram`                       | есть, строка 8   |      6 |
| `tools/plugins/sps-generator-plugin`  | есть, строка 8   |     22 |

Подсчёт ограничен файлами, которые выбирают 42 конфигурации `jest.config.ts`. У Studio, тестов Node и Bun, визуальных проверок PDF и браузерных сценариев есть отдельные способы запуска (`package.json:13,21,35,58-75`, `libs/shared/frontend/client/pdf/project.json:28-40`).

У `test:integration:scoped` 16 проектов с целью `jest:integration`. Отдельно обнаружен `libs/shared/third-parties/src/lib/telegram/index.integration.spec.ts:28-46`. Он использует Redis, исключён из модульного запуска (`libs/shared/third-parties/jest.config.ts:3`), а у его проекта нет интеграционной цели (`libs/shared/third-parties/project.json:7-11`). В 144 файла он не входит.

### Почему команда для одного файла не работает

`npm run test:file -- apps/mcp/actions.spec.ts --listTests` разворачивается в `npx nx run --target=jest:test --testFile apps/mcp/actions.spec.ts --listTests`. Явного имени проекта нет. Nx определяет проект по текущему каталогу. В корне это `@sps/source` (`project.json:2-7`). В нём нет цели `jest:test`. Путь к файлу не участвует в выборе проекта.

| Проверка из корня                                                                                          | Результат                                                          |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `npm run test:file -- apps/mcp/actions.spec.ts --listTests`                                                | Код 1, `Cannot find target "jest:test" for project "@sps/source"`  |
| `npx nx run mcp:jest:test --testFile=apps/mcp/actions.spec.ts --listTests --output-style=static`           | Код 0, все 15 файлов MCP                                           |
| `npx nx run mcp:jest:test --runTestsByPath apps/mcp/actions.spec.ts --listTests --output-style=static`     | Код 0, только `apps/mcp/actions.spec.ts`                           |
| `npx nx run mcp:jest:test --runTestsByPath apps/mcp/actions.spec.ts --output-style=static --skip-nx-cache` | Оба теста в запрошенном файле прошли. Другие файлы не запускались. |

В Nx 24.0.6 выбор проекта описан в `node_modules/nx/dist/src/command-line/run/run-one.js:254-289` и `node_modules/nx/dist/src/config/calculate-default-project-name.js:7-40`. После перехода на `nx:run-commands` аргументы получает Jest CLI. Для `--runTestsByPath` он читает отдельные позиционные пути (`node_modules/@jest/core/build/index.js:538-542,564-583`). Выбор файла по `--listTests` проверяет состав запуска. Существование и результат выполнения файла требуют отдельной проверки. Задача VS Code тоже передаёт `--testFile=${file}` и распознаёт пути внутри `libs/modules` (`.vscode/tasks.json:5-12,22-31`).

### Запуск и остановка сценариев

`test:all:scoped` вызывает после модульных и интеграционных тестов только сценарии #152. Команда `test:scenario` перебирает каталоги `issue-*` в проекте, заданном через `SCENARIO_PROJECT_NAMESPACE` (по умолчанию `singlepagestartup`). Прямой вызов `api:jest:scenario` использует общую маску Jest и обходит подготовку сервера в shell-скрипте (`package.json:36-40`, `tools/testing/test-scenario.sh:8-27`, `apps/api/project.json:139-154`).

Порядок действий в `tools/testing/test-scenario-issue.sh` объясняет, почему одна ошибка настроек приводит к нескольким сообщениям.

1. Скрипт проверяет каталог, выбирает порт и запускает или использует работающий API. По умолчанию разрешено повторное использование. Для готовности достаточно завершённого HTTP-ответа от корневого URL, включая ответ со статусом 503. Проверки принадлежности процесса этому проекту нет (строки 19–45, 101–146).
2. После выбора сервера скрипт ищет `RBAC_SECRET_KEY` в окружении и `apps/api/.env`. Запрос очистки HTTP-кэша требует ответа 200. Только затем скрипт при необходимости создаёт пользователя, ищет файлы и запускает Jest (строки 148–235). При `SCENARIO_ENSURE_SUBJECT=1` скрипт создания пользователя отдельно читает адрес из файла и по умолчанию использует `http://localhost:4000` (`apps/api/create_rbac_subject.sh:9-34`).
3. Сценарии #152 и #154 читают `RBAC_SUBJECT_IDENTITY_EMAIL` и `RBAC_SUBJECT_IDENTITY_PASSWORD` уже в Jest. После неудачного входа `afterAll` всё равно запрашивает корзину или чаты с незаполненными идентификаторами. В #152 исключение при очистке корзины прерывает дальнейшую очистку данных. Другие сценарии используют иные способы входа. Сценарий #160 обращается к API с ключом оператора и читает БД. Сценарий #258 создаёт временного анонимного пользователя. Для #213 нужен второй API.
4. При запуске через `exec env … bun server.ts` скрипт сохраняет PID процесса Bun. Когда Jest завершается, скрипт отправляет SIGTERM только своему серверу. Ни для ожидания Jest, ни для остановки сервера скрипт не задаёт предельное время (строки 48–69, 89–98, 233–235). Лимит 120 секунд относится к тестам и хукам. В #448 он увеличен до 240 секунд.

**Проверка скрипта**

Временные программы в `PATH` заменяли команды `bun` и `node`. Скрипт запускался без изменений. Локальный HTTP-сервер отвечал 503 на корневой запрос и 200 на очистку кэша. Реальные учётные данные, API и записи БД для эксперимента не использовались.

- При недоступном `apps/api/.env` и пустом ключе сервер уже принял запрос к `/` до сообщения об ошибке. Вместе с подсказкой скрипта появились сообщения `realpath` и `get_env`. Итоговый код 1.
- С тестовым ключом и пустыми данными входа для #152 скрипт дошёл до команды Jest. При её коде 17 скрипт вернул 17, освободил свой порт и в отдельном запуске оставил ранее запущенный сервер работать.
- Когда дочерняя команда осталась активной, через 4 секунды скрипт продолжал ждать, а порт оставался занят. Внешняя проверка остановила группу процессов и подтвердила освобождение порта. Это проверка порядка действий и владения процессом. Причина исторического зависания с реальными Bun и Jest не установлена.

### Проверки и ограничения

Ревизия `1a3b0c5a60`, Node.js 24.22.3, npm 11.19.1, Nx 24.0.6, Jest 30.5.2. Проверки выполнялись в существующем рабочем каталоге. Проекты и файлы сопоставлены по выводу `nx show projects --withTarget=jest:test --json`, `nx show projects --withTarget=jest:integration --json` и `--listTests --json` для каждой конфигурации Jest. Все 843 пути уникальны.

| Что запускалось                                                                        | Наблюдаемый результат                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Все непустые наборы вне списка `test:unit:scoped`, напрямую через Jest с `--runInBand` | Из 1 626 прошедших тестов 1 132 находятся в `libs/`. Ещё один пропущен из-за `describe.skip` в `libs/shared/backend/api/src/lib/query-builder/order-by.spec.ts:17`.                                         |
| Библиотеки из сентябрьского аудита, учтены в строке выше                               | В `backend-utils` прошли 416 тестов, в конфигурации БД 10, в провайдере файлов 9. Каталог `public/test` уже существовал, поэтому случай с отсутствующим родительским каталогом отдельно не воспроизводился. |
| MCP с локальными настройками, учтён в первой строке                                    | Прошли 136 тестов в 15 файлах.                                                                                                                                                                              |
| Отдельная проверка без доступа к `apps/mcp/.env`                                       | С ограничением `sandbox-exec` процесс получал `ENOENT` при обращении к файлу. С другим `API_SERVICE_URL` прошли 24 теста `operations.spec.ts`. При скрытом файле также прошли все 54 модульных теста API.   |
| `npm run test:unit:scoped -- --output-style=static --skip-nx-cache`                    | До остановки из-за нагрузки на память прошли 823 теста в 142 файлах. Код 130 означает прерывание. Полный запуск в чистом окружении не подтверждён.                                                          |

Эти команды из корня проекта показывают список файлов `backend-utils` и запускают тесты этой библиотеки.

```bash
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false
export TS_NODE_COMPILER_OPTIONS='{"moduleResolution":"node16","module":"Node16","customConditions":null}'
node --experimental-vm-modules node_modules/jest/bin/jest.js \
  --config libs/shared/backend/utils/jest.config.ts --runInBand --listTests --json
node --experimental-vm-modules node_modules/jest/bin/jest.js \
  --config libs/shared/backend/utils/jest.config.ts --runInBand
```

## Code References

- `apps/api/jest.config.ts:4-7`, `apps/api/jest.integration.config.ts:4`, `apps/api/jest.scenario.config.ts:4-9` задают границы выборок API.
- `apps/mcp/lib/content-management/operations.spec.ts:440-490` подменяет `fetch` и проверяет адрес. В `apps/mcp/lib/content-management/file-storage.ts:164` тот же базовый URL соединяется с маршрутом модели. Источник значения указан в `libs/shared/utils/src/lib/envs/host.ts:7-8`.
- `libs/shared/backend/utils/src/lib/http-error/paterns/index.ts:93-110` и `libs/shared/backend/utils/src/lib/http-error/index.spec.ts:114-146` содержат категорию 422 и её проверки. В `libs/providers/file-storage/src/lib/local/index.ts:36` вызов `mkdir` создаёт и недостающие родительские каталоги.
- `apps/api/create_env.sh:9-13,123-135` создаёт переменные пользователя для новой установки. При существующем файле скрипт выходит. `jest.setup.ts:11-23` загружает `apps/api/.env`, затем `apps/host/.env.local`. Имена `API_RBAC_SUBJECT_IDENTITY_*` в `.agents/.env.example:34-38` относятся к браузерным проверкам.

В таблице ниже пути отсчитываются от `apps/api/specs/scenario/singlepagestartup/`.

| Участок                                                                          | Где проверено                                                                                                                                                                                 |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Вход, очистка корзины и запрос с пустым ID                                       | `issue-152/test-utils/auth.ts:22-34`, `issue-152/backend-cart.scenario.spec.ts:40-59`, `issue-152/frontend-cart.scenario.spec.tsx:89-112`, `issue-152/test-utils/fixtures.ts:225-232,269-287` |
| Вход и очистка чатов                                                             | `issue-154/backend-social-chat-threads.scenario.spec.ts:88-120,241-255,330-336`                                                                                                               |
| Проверка количества товаров через API и БД                                       | `issue-160/backend-count.scenario.spec.ts:26-31,55-100`                                                                                                                                       |
| SIGKILL, если через три секунды после SIGTERM свой дочерний процесс ещё работает | `issue-230/backend-paykeeper-identifiers.scenario.spec.ts:211-234`                                                                                                                            |
| Условная очистка и закрытие PostgreSQL, отключение Redis                         | `issue-258/backend-cart-duplicate.scenario.spec.ts:21-62`, `issue-280/registration.scenario.spec.ts:58-62`                                                                                    |
| Лимит времени отдельного теста                                                   | `../jest.setup.ts:1`, `issue-448/linear-work.scenario.spec.ts:41`                                                                                                                             |

## Architecture Documentation

- Команды и состав проектов определены в корневом `package.json`, общая команда Jest в `nx.json`, цели и фильтры в `project.json` и конфигурациях проектов. Шаблон нового модуля `tools/plugins/sps-generator-plugin/src/coder/root/libs/modules/[module]/files/project.json.template:7-10` не объявляет целей Jest.
- Запуск сервера и выбор сценариев принадлежат `tools/testing`. Сценарии разделены по проектам `singlepagestartup` и `startup`, затем по номеру задачи (`apps/api/specs/scenario/README.md:3-23,41-65`). Все 30 текущих файлов находятся в 15 каталогах задач фреймворка. В `startup` пока только инструкция и `.gitkeep`. Одинаковый номер задачи в разных проектах не гарантирует одинаковых требований к учётным данным.
- Тесты, соединяющие модули с глобальными middleware, принадлежат API. Проверки отдельных сервисов остаются в модулях. Даже тестовый импорт попадает в граф Nx (`apps/api/README.md:99-110`, `.agents/contracts/engineering/module-dependencies.md`). В `apps/api/README.md:117-149` описан сценарий #213 с двумя отдельными процессами API.
- В `README.md:673-688,779-794` критерием служит наблюдаемый результат. Для #240 различимы состав файлов, фактическое исполнение, код завершения, порядок сообщений и состояние портов. Код 0 возможен и при пустой выборке.

## Historical Context (from thoughts/)

- Аудит в [тикете #240](../../tickets/singlepagestartup/ISSUE-240.md) относится к `29370bcbf8`. [Журнал #240](../../processes/singlepagestartup/ISSUE-240.md) связывает расхождение количества товаров с чужим API на порту 4000. Коммит `4d5f13b70d` разделил тесты API и исправил адрес в тесте MCP.
- [#241](https://github.com/singlepagestartup/singlepagestartup/issues/241) закрыта. Коммит `b124c57c41` восстановил 422 и переименовал цель. [План #241](../../plans/singlepagestartup/ISSUE-241.md) ограничивает пересечение с #240 переименованием цели.
- [#175](../../handoffs/singlepagestartup/ISSUE-175-progress.md) и [#185](../../handoffs/singlepagestartup/ISSUE-185-progress.md) фиксируют прежнюю ошибку `lastIndexOf`. Коммит `682f1c222a` заменил исполнитель Jest и запуск API. [Журнал #160](../../processes/singlepagestartup/ISSUE-160.md) описывает ожидание после успешных тестов, но не устанавливает, какой ресурс оставался открыт.

## Related Research

- [#150](ISSUE-150.md) описывает исходный состав тестовых команд, [#152](ISSUE-152.md) вводит сценарии по проектам и задачам, [разбор от 18 декабря](2026-12-18-issue-triage.md#240-запуск-тестов) фиксирует нынешнюю ошибку выбора корневого проекта.

## Open Questions

1. Критерий #240 охватывает библиотеки с `jest.config.ts`. Должна ли общая команда также запускать MCP, Telegram и генератор? В трёх из восьми библиотек без цели Jest не находит тестов. Тикет допускает удаление ненужной конфигурации.
2. Сохраняется ли `test:file` как команда для модульных тестов или прекращается её поддержка? Тикет допускает оба исхода. Отдельная задача VS Code использует тот же устаревший аргумент.
3. Сколько времени можно ждать завершения после ошибки? Отдельно остаётся вопрос о том, как сценарии каждого проекта указывают необходимые учётные данные и какие запущенные серверы могут использовать повторно.

## Known Pitfalls (from implementation)

### Browser navigation under load

- **Occurrences**: 2
- **Stage**: Browser verification after the Startup merge
- **Symptom**: The administration overview timed out while Jest was active. A later cart reload reached the correct URL but missed the 45 second navigation deadline while TypeScript was checking the workspace.
- **Root Cause**: Both failures coincided with heavy local jobs. A timing correlation alone cannot establish the cause.
- **Fix**: Repeated each check with the same assertions and timeout. The full administration suite passed. The isolated cart removal check passed in 11.2 seconds.
- **Reusable Pattern**: Run resource-intensive checks separately from Chromium when diagnosing timeouts. Preserve the first failure and report exactly which tests ran again.
- **References**: `tools/testing/administration/overview.mjs`, `tools/testing/authentication/authentication.browser.spec.mjs`.

### A successful process can conceal an incomplete test run

- **Occurrences**: 3
- **Stage**: Scenario, project and single-file selection
- **Symptom**: A project filter selected nothing, an issue report omitted a requested file and a wrapper hid a failing test. All three commands returned zero.
- **Root Cause**: The outer process status did not establish the selected projects, files or tests that passed.
- **Fix**: Check the filter against Nx targets and validate Jest success and the reported paths against the selection. Keep intentionally empty configurations valid.
- **Reusable Pattern**: Exercise each command with a failing child and an incomplete selection. Check the caller's exit status.
- **References**: `tools/testing/test-scoped.mjs`, `tools/testing/test-file.mjs`, `tools/testing/scenario-runner.mjs`.
