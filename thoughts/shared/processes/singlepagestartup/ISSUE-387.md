---
issue_number: 387
issue_title: "Fresh install: в Getting Started пропущено создание bootstrap-администратора"
repository: singlepagestartup
created_at: 2026-12-19T20:28:22Z
last_updated: 2026-12-19T23:46:38Z
status: active
current_phase: implement
---

# Process Log: ISSUE-387 - Fresh install: в Getting Started пропущено создание bootstrap-администратора

## Purpose

Создание первого администратора при установке SPS и проверка входа без доставки письма.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: in_progress
- Current phase: implement
- Next step: verify the browser and Swarm installation before Code Review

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

- Summary: После миграций и штатного seed внутренняя команда RBAC создаёт первого администратора в одной транзакции. Команда берёт готовые адрес и пароль из `apps/api/.env` локально и из секретов окружения GitHub при развёртывании. Обычная регистрация требует код.
- Outputs: [План из трёх этапов](../../plans/singlepagestartup/ISSUE-387.md) охватывает запись в БД, локальный запуск и развёртывание, затем BDD и инструкции. Он уточняет [источник локальных реквизитов](https://github.com/singlepagestartup/singlepagestartup/issues/387#issuecomment-7876035410) и заменяет [прежний план](https://github.com/singlepagestartup/singlepagestartup/issues/387#issuecomment-7874748495).
- Notes: Владелец принял [уточнение о локальных реквизитах](https://github.com/singlepagestartup/singlepagestartup/issues/387#issuecomment-7876142421) и согласовал реализацию в том же PR.

### Implement

- Summary: После [версии с отметкой установки](https://github.com/singlepagestartup/singlepagestartup/commit/0fee925e83cf976c6f27a8d496deb6f262087e59) владелец уточнил поведение повторного запуска. Команда находит парольную Identity по почте, при потере связи создаёт новый Subject и восстанавливает роли и личный профиль. Удалённая Identity создаётся заново с паролем из конфигурации. Действующий пароль и прежние Subjects сохраняются.
- Outputs: [PR #547](https://github.com/singlepagestartup/singlepagestartup/pull/547), [описание PR](../../prs/547_description.md), [первый запуск](../../../../GETTING_STARTED.md#install-and-run), [развёртывание](../../../../tools/deployer/README.md#first-administrator-in-github-actions), [сценарий](../../../../tools/testing/first-administrator.test.ts), [результаты](../../handoffs/singlepagestartup/ISSUE-387-progress.md#что-проверено).
- Notes: Проверены создание без API, повторный seed, выгрузка, вход, смена пароля, отзыв роли и удаление аккаунта. [Ручная проверка и ограничения](../../handoffs/singlepagestartup/ISSUE-387-progress.md#ограничения-проверок) остаются открытыми.

## Incident Log

<!-- incident-count: 8 -->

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
- **Fix**: В пересмотренном плане команда работает после seed через сервисы RBAC. На сервере временные секреты доступны одноразовой задаче. В рабочий API они не передаются. Технический признак подтверждения и исключение из проверки кода удалены из PR.
- **Preventive Action**: Проверять отдельно создание без HTTP, повтор после смены пароля, отзыв роли и удаление временных секретов при ошибке.
- **References**: [Обсуждение параметра](https://github.com/singlepagestartup/singlepagestartup/pull/547#discussion_r4990207342), [генератор окружения](../../../../create_env.sh#L5), [конфигурация Swarm](../../../../tools/deployer/api/docker-compose.api.yaml.j2#L11), [новый план](../../plans/singlepagestartup/ISSUE-387.md).

### Incident 7 — Источник локального пароля

- **Phase**: Plan
- **Occurrences**: 1
- **Symptom**: В плане владелец получал пароль из терминала после создания учётной записи, хотя оба значения уже доступны в `apps/api/.env`.
- **Root Cause**: В описании первого запуска смешались подготовка файла окружения и создание администратора в базе.
- **Fix**: Команда читает готовую пару из файла. Владелец задаёт обе переменные. По умолчанию оба поля пусты.
- **Preventive Action**: В BDD проверить вход с паролем из файла, неизменность файла, отсутствие пароля в выводе и отказ при неполной паре.
- **References**: [Подготовка окружения](../../../../apps/api/create_env.sh#L133), [чтение реквизитов](../../../../apps/api/src/db/first-administrator.ts#L18), [этап установки](../../plans/singlepagestartup/ISSUE-387.md#phase-2-локальная-установка-и-развёртывание).

### Incident 8 — Окружение дочерних процессов в тестах

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: TypeScript отклонил вызовы `spawnSync` с неполным `ProcessEnv`, хотя тесты Bun прошли.
- **Root Cause**: Типы Next.js требуют `NODE_ENV`. Тесты передают процессам только явно выбранные переменные, чтобы не раскрыть рабочие реквизиты.
- **Fix**: В окружение дочерних процессов добавлено `NODE_ENV=test`. Проверка 17 файлов TypeScript прошла.
- **Preventive Action**: Проверять типы окружения отдельно от выполнения тестов. Передавать дочернему процессу только нужные переменные.
- **References**: [Проверка генератора](../../../../tools/dev/create-env.test.ts), [проверка развёртывания](../../../../tools/dev/deploy-credentials.test.ts).

## Reusable Learnings

- HTTP 200 от `/authentication/me` возможен с пустой сессией. Успех подтверждают `authenticated: true`, правильный ID пользователя и сохранённая связь с ролью `admin`.
- Наличие другого администратора не определяет состояние выбранной учётной записи. Ключ поиска — нормализованная почта. Перед окончательным отзывом роли или удалением учётной записи сначала убирают оба значения из конфигурации.
