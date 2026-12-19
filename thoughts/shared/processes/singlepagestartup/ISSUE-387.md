---
issue_number: 387
issue_title: "Fresh install: в Getting Started пропущено создание bootstrap-администратора"
repository: singlepagestartup
created_at: 2026-12-19T20:28:22Z
last_updated: 2026-12-19T21:59:49Z
status: active
current_phase: implement
---

# Process Log: ISSUE-387 - Fresh install: в Getting Started пропущено создание bootstrap-администратора

## Purpose

Создание первого администратора в новом проекте SPS и проверка входа по реквизитам из окружения API.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: in_progress
- Current phase: implement
- Next step: finish verification and submit PR #547 for review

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

- Summary: Пользователь принял исследование и уточнил задачу. Первый этап охватывает регистрацию с проверенным ключом оператора, второй — скрипт, проверку входа и инструкции установки.
- Outputs: [План реализации](../../plans/singlepagestartup/ISSUE-387.md) и [комментарий в #387](https://github.com/singlepagestartup/singlepagestartup/issues/387#issuecomment-7874748495). При создании оператором `createdAt` и `emailVerifiedAt` новой Identity совпадают. Обычная регистрация сохраняет проверку кода.
- Notes: В четырёх наборах тестов RBAC прошла 51 проверка текущего поведения. Пробный запрос с действительным тестовым ключом без кода вернул HTTP 400 до вызова сервиса. Результаты относятся к исходной версии.

### Implement

- Summary: Оператор создаёт учётную запись через маршрут регистрации с проверенным ключом. Скрипт проверяет владельца Identity и вход, назначает роль и сверяет результат. Публичная регистрация сохраняет проверку кода.
- Outputs: [Черновик PR #547](https://github.com/singlepagestartup/singlepagestartup/pull/547), [описание PR](../../prs/547_description.md), [BDD-сценарий первого запуска](../../../../tools/testing/first-administrator.test.ts), [инструкция установки](../../../../GETTING_STARTED.md#install-and-run), [результаты проверок](../../handoffs/singlepagestartup/ISSUE-387-progress.md#что-проверено).
- Notes: На новой базе проверены создание пользователя, повторный запуск и вход по паролю без Host и SES. Пройдены 62 модульных теста, 8 интеграционных и 3 сценария регистрации. [Ограничения](../../handoffs/singlepagestartup/ISSUE-387-progress.md#ограничения-проверок) затрагивают полный набор RBAC, глобальную проверку импортов и браузерный вход. Ручная приёмка остаётся открытой.

## Incident Log

<!-- incident-count: 5 -->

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
- **Fix**: В объём #387 входит поддержка ключа на существующем маршруте регистрации. При создании оператор подтверждает адрес, сервис записывает обе даты одновременно. Отдельная операция обновления не требуется.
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

## Reusable Learnings

- HTTP 200 от `/authentication/me` возможен с пустой сессией. Успех подтверждают `authenticated: true`, правильный ID пользователя и сохранённая связь с ролью `admin`.
