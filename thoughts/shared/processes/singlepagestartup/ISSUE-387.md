---
issue_number: 387
issue_title: "Fresh install: в Getting Started пропущено создание bootstrap-администратора"
repository: singlepagestartup
created_at: 2026-12-19T20:28:22Z
last_updated: 2026-12-19T22:38:33Z
status: active
current_phase: plan
---

# Process Log: ISSUE-387 - Fresh install: в Getting Started пропущено создание bootstrap-администратора

## Purpose

Создание первого администратора при установке SPS и проверка входа без доставки письма.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: not_started
- Current phase: plan
- Next step: human review, then core/30-implement

## Phase Notes

### Create

- Summary: Автор [#387](https://github.com/singlepagestartup/singlepagestartup/issues/387) описал HTTP 401 при первом входе после установки в дочернем проекте.
- Outputs: [ISSUE-387.md](../../tickets/singlepagestartup/ISSUE-387.md)
- Notes: Переход из Triage в Research Needed согласован с пользователем.

### Research

- Summary: В обеих инструкциях пропущен шаг создания первого администратора. После #280 новому пользователю нужны код из письма и работающий Host. Существующий скрипт проверяет вход, владельца и роль.
- Outputs: [Исследование](../../research/singlepagestartup/ISSUE-387.md) и [комментарий в #387](https://github.com/singlepagestartup/singlepagestartup/issues/387#issuecomment-7874286833).
- Notes: Восемь проверок с локальной имитацией API прошли. Проверен синтаксис шести скриптов через `bash -n`. Реальная установка с доставкой письма не выполнялась. `npm run check:sdk-imports` завершился с кодом 1 на ранее существовавших импортах, в том числе `apps/api/specs/integration/social-profile-article.integration.spec.ts:26`. В изменениях #387 только Markdown.

### Plan

- Summary: После миграций и штатного seed внутренняя команда RBAC создаёт первого администратора в одной транзакции. Локально владелец получает сгенерированный пароль, для сервера задаёт адрес и пароль заранее. Обычная регистрация требует код.
- Outputs: [План из трёх этапов](../../plans/singlepagestartup/ISSUE-387.md) охватывает запись в БД, локальный запуск и развёртывание, затем BDD и инструкции. Он заменяет [прежний план](https://github.com/singlepagestartup/singlepagestartup/issues/387#issuecomment-7874748495).
- Notes: В [черновике #547](https://github.com/singlepagestartup/singlepagestartup/pull/547) остаётся HTTP-вариант. Для нового плана проверены пути запуска, границы транзакции, настройки окружения и структура сценария в tools. Реализация и проверка на стенде ещё предстоят.

### Implement

- Summary: В предыдущей версии [583d77faa9](https://github.com/singlepagestartup/singlepagestartup/commit/583d77faa99ca27ff40fc1ca2c735f6509d709e2) оператор создаёт учётную запись через маршрут регистрации с проверенным ключом. Скрипт проверяет владельца Identity и вход, назначает роль и сверяет результат. Публичная регистрация сохраняет проверку кода.
- Outputs: [Черновик PR #547](https://github.com/singlepagestartup/singlepagestartup/pull/547), [описание PR](../../prs/547_description.md), [BDD-сценарий первого запуска](../../../../tools/testing/first-administrator.test.ts), [инструкция установки](../../../../GETTING_STARTED.md#install-and-run), [результаты проверок](../../handoffs/singlepagestartup/ISSUE-387-progress.md#что-проверено).
- Notes: Результаты относятся к HTTP-варианту. На новой базе проверены создание пользователя, повторный запуск и вход по паролю без Host и SES. Пройдены 62 модульных теста, 8 интеграционных и 3 сценария регистрации. [Ограничения](../../handoffs/singlepagestartup/ISSUE-387-progress.md#ограничения-проверок) затрагивают полный набор RBAC, глобальную проверку импортов и браузерный вход. Ручная приёмка остаётся открытой.

## Incident Log

<!-- incident-count: 6 -->

### Incident 1 — Порядок запуска из исходного отчёта устарел

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: В #387 Host указан после создания пользователя. В текущей версии без Host новое письмо с кодом не формируется.
- **Root Cause**: После ревизии `a899c5a7d1` регистрация с паролем стала требовать подтверждения адреса.
- **Fix**: В исследовании разделены первая регистрация с работающими API и Host и повторный вход без нового кода.
- **Preventive Action**: При проверке инструкций прослеживать вызовы регистрации до генератора письма и сверять их с версией из отчёта.
- **References**: [#280](https://github.com/singlepagestartup/singlepagestartup/commit/5857fb950514bc100cd71e381ba5a38e83377a0f), [создание администратора](../../../../apps/api/README.md#creating-an-administrator).

### Incident 2 — Действующий ключ оператора не отменяет проверку кода

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: Для запуска без почты недостаточно добавить команду в инструкции. Обработчик регистрации отклоняет запрос оператора с логином и паролем.
- **Root Cause**: Middleware подтверждает полномочия оператора. Обработчик и сервис независимо требуют код. На новой установке ещё нет Identity для обновления, а общий API Identity не принимает дату подтверждения.
- **Fix**: Первый вариант плана предусматривал поддержку ключа на существующем маршруте регистрации. При пересмотре #387 создание администратора перенесено в отдельную команду установки. См. Incident 6.
- **Preventive Action**: При проверке прав прослеживать запрос через middleware, схему входных данных и сервис до записи в базу.
- **References**: [Уточнение задачи](../../tickets/singlepagestartup/ISSUE-387.md#уточнение-при-планировании), [проверка запроса](../../research/singlepagestartup/ISSUE-387.md#что-проверяет-api-при-запросе-с-ключом).

### Incident 3 — Тип контекста Hono в тесте

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Проверка типов выдала TS2769 при установке признака оператора.
- **Root Cause**: Тестовый Hono был объявлен без переменной контекста RBAC.
- **Fix**: У тестового приложения явно указан тип переменной RBAC_PRIVILEGED_CONTEXT_KEY.
- **Preventive Action**: Проверять тесты TypeScript отдельно от запуска Jest, где отключена диагностика ts-jest.
- **References**: [Тест обработчика](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/authentication/email-and-password/registration/index.spec.ts)

### Incident 4 — Списки RBAC возвращают только метаданные

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Регистрация вернула 201, в базе появилась Identity, но скрипт не смог найти её и завершился с кодом 1.
- **Root Cause**: В списке Identity доступны только ID и даты. Списки связей также скрывают поля участников. В имитации API на этапе исследования были полные записи.
- **Fix**: Скрипт фильтрует коллекции на сервере. Адрес, провайдера и владельца он сверяет через запросы по ID. Назначение роли ищет по двум точным ID.
- **Preventive Action**: Проверять установку через реальное приложение с миграциями и seed. При чтении коллекции учитывать набор полей метаданных.
- **References**: [Формат коллекции](../../../../libs/shared/backend/api/src/lib/output-schema/index.ts#L6), [первый запуск](../../../../tools/testing/first-administrator.test.ts)

### Incident 5 — Нагрузка при запуске полного набора RBAC

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: При запуске двух процессов Jest система начала активно использовать файл подкачки. В последовательном запуске с лимитом памяти Jest многократно перезапускал процесс.
- **Root Cause**: В доступную память не помещался полный прогон вместе с другими процессами на машине.
- **Fix**: Остановлены только процессы проверки #387. Наборы для регистрации, Identity и личного профиля прошли по отдельности. Полный набор остался непроверенным.
- **Preventive Action**: На загруженной машине запускать связанные с задачей наборы по путям в одном процессе и следить за расходом памяти.
- **References**: [Конфигурация Jest](../../../../nx.json#L79), [план проверок](../../plans/singlepagestartup/ISSUE-387.md#testing-strategy)

### Incident 6 — Установка первого администратора меняла правила HTTP-регистрации

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: Для первой установки потребовались работающий API, ключ оператора и признак подтверждения почты в нескольких слоях регистрации.
- **Root Cause**: Скрипт создавал администратора через общий маршрут. При переносе этой операции в запуск контейнера возник дополнительный риск. Генератор окружения копирует переменные процесса в файл, а вывод контейнера сохраняется в journald.
- **Fix**: В пересмотренном плане команда работает после seed через сервисы RBAC. На сервере временные секреты доступны одноразовой задаче. В рабочий API они не передаются. Технический признак подтверждения и исключение из проверки кода предстоит убрать из PR.
- **Preventive Action**: Проверять отдельно создание без HTTP, повтор после смены пароля, отзыв роли и удаление временных секретов при ошибке.
- **References**: [Обсуждение параметра](https://github.com/singlepagestartup/singlepagestartup/pull/547#discussion_r4990207342), [генератор окружения](../../../../create_env.sh#L5), [конфигурация Swarm](../../../../tools/deployer/api/docker-compose.api.yaml.j2#L11), [новый план](../../plans/singlepagestartup/ISSUE-387.md).

## Reusable Learnings

- HTTP 200 от `/authentication/me` возможен с пустой сессией. Успех подтверждают `authenticated: true`, правильный ID пользователя и сохранённая связь с ролью `admin`.
- Проверка наличия роли `admin` не отличает новую установку от отзыва прав. Отдельная отметка об успешной установке должна пережить удаление пользователя и повторный seed.
