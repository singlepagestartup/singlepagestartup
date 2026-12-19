---
date: 2026-12-19T21:07:47Z
issue_number: 387
repository: singlepagestartup
topic: "Создание первого администратора без письма и кода"
status: approved
---

# Создание первого администратора без письма и кода — план реализации #387

## Overview

После миграций, загрузки начальных данных и запуска API команда `./apps/api/create_rbac_subject.sh` создаёт администратора с личным профилем и ролью `admin`. Войти по паролю можно сразу, даже если Host ещё не запущен и Amazon SES не настроен.

## Current State Analysis

[Генератор окружения](../../../../apps/api/create_env.sh#L123) сохраняет адрес и пароль. Стандартный seed загружает роли, но пропускает пользователей, их способы входа и назначения ролей. В обеих [инструкциях установки](../../research/singlepagestartup/ISSUE-387.md#где-расходятся-инструкции) пропущена команда создания администратора. Так возник HTTP 401 в [#387](https://github.com/singlepagestartup/singlepagestartup/issues/387).

### Key Discoveries

- [Скрипт](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/apps/api/create_rbac_subject.sh#L320) для нового адреса запрашивает код и ждёт ввода в терминале. После #280 для отправки нужны Host и SES.
- [Middleware](../../../../libs/middlewares/src/lib/is-authorized/index.ts#L67) уже проверяет `X-RBAC-SECRET-KEY`. В [локальной проверке](../../research/singlepagestartup/ISSUE-387.md#что-проверяет-api-при-запросе-с-ключом) даже с действительным ключом запрос без кода получил HTTP 400 до вызова сервиса.
- [Общая операция обновления Identity](../../../../libs/modules/rbac/models/identity/backend/app/api/src/lib/service/singlepage/index.ts#L103) запрещает запись пароля и даты подтверждения. До первой регистрации самой записи ещё нет.

## Desired End State

При создании новой Identity оператор подтверждает адрес своим ключом. В базе поля `emailVerifiedAt` и `createdAt` этой Identity содержат одну и ту же дату и время. Письмо не отправляется. Скрипт проверяет вход по паролю и назначение роли, завершается с кодом 0 и выводит `OK: <email> has admin role on subject <id>`. Повторный запуск возвращает тот же ID, сохраняет пароль и обе даты. Личный профиль и связь с ролью `admin` не дублируются.

## What We're NOT Doing

- Не меняем seed, схему БД, общий CRUD Identity, права ролей, публичные SDK и формы входа.
- Не добавляем маршрут, настройку отключения проверок или параметр клиента для подтверждения адреса.
- Не подтверждаем задним числом адреса существующих пользователей. Проверка кодом сохраняется для обычной регистрации, добавления пароля и смены адреса.

## Implementation Approach

Использовать существующий `POST /api/rbac/subjects/authentication/email-and-password/registration`. Subject отвечает за регистрацию и профиль, Identity — за пароль и даты. Назначение `admin` остаётся отдельным действием скрипта после проверки владельца. Изменения в Singlepage проходят через действующие [расширения Startup](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/service/startup/authentication/email-and-password/registration.ts#L1).

## Phase 1. Регистрация с проверенным ключом оператора

### Overview

Разрешить серверному запросу с логином и паролем создать новую учётную запись за один вызов регистрации. Для остальных способов регистрации сохранить действующие проверки.

### Changes Required

1. **Обработчик Subject.** В [обработчике регистрации](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/authentication/email-and-password/registration/index.ts#L118) брать признак оператора только из `RBAC_PRIVILEGED_CONTEXT_KEY`. Передавать его отдельно от данных клиента через [сервис аутентификации](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/email-and-password/index.ts#L15). Наличие заголовка, роль, JWT и поля формы сами по себе права не дают. Сохранить действующие ограничения частоты запросов и `no-store`.
2. **Регистрация.** В [сервисе](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/email-and-password/registration.ts#L75) пропускать проверку кода только для подтверждённого оператора при `purpose=registration` (включая значение по умолчанию), без пользовательской или гостевой сессии, без `challengeId` и `code`. Если передано хотя бы одно из этих полей, требовать полную пару и проверять код. Сохранить правила пароля, нормализацию адреса, [блокировки и проверку конфликтов](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/accounts.ts#L45), связь с Subject и штатные роли. Использовать [завершение входа](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/index.ts#L823) для создания личного профиля и прав владельца.
3. **Даты Identity.** В [сервисе Identity](../../../../libs/modules/rbac/models/identity/backend/app/api/src/lib/service/singlepage/index.ts#L232) при создании записи оператором получить время на сервере один раз и сохранить его в обоих полях [одной вставкой](../../../../libs/modules/rbac/models/identity/backend/app/api/src/lib/repository.ts#L102). Игнорировать даты из запроса. По-прежнему [скрывать служебные поля в ответе](../../../../libs/modules/rbac/models/identity/backend/repository/database/src/lib/index.ts#L5).

### Success Criteria

#### Automated Verification

- [ ] `npx nx run @sps/rbac:jest:test` проверяет оба способа регистрации, поддельные поля формы, неполный или неверный код, ограничения пароля и конфликты с существующими способами входа.
- [ ] `npx nx run @sps/rbac:jest:integration` и `npm run test:scenario:issue -- singlepagestartup 280` проверяют сохранённые даты, сессию, профиль, отсутствие выдачи `admin` самой регистрацией и обычную регистрацию с кодом.
- [x] С действительным ключом запрос без кода получает HTTP 201. Без ключа или с неверным ключом регистрация без кода отклонена, записи не появились. Регистрация с ключом без кода не вызывает службу доставки и не создаёт запись Action с кодом.

#### Manual Verification

- [ ] На локальном API при выключенном Host и без настроек SES новый пользователь сразу входит по паролю. При обычной регистрации без ключа завершить её одним логином и паролем нельзя.

## Phase 2. Скрипт и инструкции первого входа

### Overview

Сделать первый и повторный запуск доступными без интерактивного терминала. Проверять результат по владельцу учётной записи и сохранённой роли.

### Changes Required

1. **Скрипт.** В [register_identity](../../../../apps/api/create_rbac_subject.sh#L320) убрать ввод кода и вызов `/registration/code`. Передать [существующий набор полей логина и пароля](../../../../apps/api/create_rbac_subject.sh#L170) на маршрут регистрации с ключом оператора. Сохранить передачу пароля через стандартный ввод, правила повторов при сетевых ошибках и защиту секретов в выводе.
2. **Повторный запуск.** Сохранить [проверку владельца, выдачу роли и повторный вход](../../../../apps/api/create_rbac_subject.sh#L345). При уже существующей Identity или частичном успехе заново прочитать данные, [войти по паролю](../../../../apps/api/create_rbac_subject.sh#L176) и сверить ID из `/authentication/me` с владельцем Identity. Не назначать роль по одному совпадению адреса. При неверном пароле или несовпадении владельца завершиться с ошибкой.
3. **Установка.** Согласовать [GETTING_STARTED.md](../../../../GETTING_STARTED.md#L33), [README.md](../../../../README.md#L550), [руководство API](../../../../apps/api/README.md#L151) и разделы о [ротации](../../../../tools/deployer/README.md#L570) и [проверке обновления](../../../../tools/deployer/README.md#L1395). Для новой базы указать порядок из ручной проверки, Bash, `curl`, `jq`, `API_SERVICE_URL` и переменные `RBAC_SUBJECT_IDENTITY_EMAIL`, `RBAC_SUBJECT_IDENTITY_PASSWORD`, `RBAC_SECRET_KEY` в `apps/api/.env`. Не публиковать значения секретов.
4. **Смысл подтверждения.** В документации [Subject](../../../../libs/modules/rbac/models/subject/README.md#L430) и [Identity](../../../../libs/modules/rbac/models/identity/README.md#L15) описать подтверждение оператором. Скрипт не проверяет доступ к ящику. Указать адрес под контролем администратора, поскольку на него может прийти [письмо для восстановления пароля](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/authentication/email-and-password/forgot-password.ts#L77).

### Success Criteria

#### Automated Verification

- [x] `bash -n apps/api/create_rbac_subject.sh` и `git diff --check` проходят. При запуске без терминала локальный HTTP-тест фиксирует один запрос регистрации при создании, ноль при повторе и ни одного запроса кода. Вывод не содержит пароль, ключ или токены.
- [x] Запуск скрипта с вводом из `/dev/null` дважды завершается с кодом 0 для одного Subject. Неверный ключ, отсутствующая роль, неверный пароль и расхождение ID не дают новых прав. Проверить результат на стороне API.
- [x] Запустить `npm run check:sdk-imports` и сверить результат с [известными нарушениями](../../processes/singlepagestartup/ISSUE-387.md#research). В изменённых файлах нет новых нарушений.

#### Manual Verification

- [ ] Пройти обе инструкции на новой установке. До запуска Host скрипт подтверждает вход и роль. После запуска Host администратор входит с теми же данными и видит свой профиль.
- [ ] После второго запуска остаются исходные идентификаторы, пароль, даты и единственное назначение `admin`. Обычная регистрация по-прежнему требует код.

## Testing Strategy

| Сценарий | Создание первого администратора                                                            |
| -------- | ------------------------------------------------------------------------------------------ |
| Given    | API работает, роли загружены, адрес свободен. Host выключен, отправка писем не настроена.  |
| When     | Оператор дважды запускает скрипт без терминала.                                            |
| Then     | Вход работает после первого запуска. Второй запуск сохраняет ту же учётную запись и права. |

### Unit Tests

Расширить тесты [обработчика](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/authentication/email-and-password/registration/index.spec.ts), [регистрации](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/email-and-password/index.spec.ts) и [Identity](../../../../libs/modules/rbac/models/identity/backend/app/api/src/lib/service/singlepage/index.spec.ts). Проверить, что переданные клиентом флаги и даты не заменяют ключ. Для обычной регистрации подтвердить вызов проверки кода, для операторской — отсутствие вызовов проверки и отправки. Для скрипта проверять HTTP-запросы, результат и код выхода.

### Framework end-to-end test

- [x] В `tools/testing` проверить первый запуск на новой установке. После миграций и штатного seed роль `admin` существует, таблицы Subject и Identity пусты, роль никому не выдана. При наличии пользователей тест прерывается до запуска скрипта.
- [x] Запустить настоящий `./apps/api/create_rbac_subject.sh` без терминала. Проверить создание по одной записи Subject и Identity, их связь, личный профиль, равенство дат, вход с паролем и назначение роли этому Subject. Повторить запуск и убедиться, что идентификаторы и даты прежние, а дубликатов нет.

### Integration Tests

Расширить [сценарий #280](../../../../apps/api/specs/scenario/singlepagestartup/issue-280/registration.scenario.spec.ts#L71) запросом через реальную цепочку middleware. На подключённой базе разработки использовать уникальные тестовые адреса. Прочитать обе даты по одному ID через внутренние методы Identity и сравнить в UTC без допуска на расхождение. [Типы полей PostgreSQL](../../../../libs/modules/rbac/models/identity/backend/repository/database/src/lib/fields/singlepage.ts#L8) по-разному учитывают часовой пояс. При сбое создания профиля после сохранения учётной записи проверить восстановление при входе без дубликатов. Удалять только данные сценария, включая тестовые права и профиль.

### Manual Testing Steps

1. На новой установке выполнить `npm install`, `./up.sh`, `npx nx run api:db:seed`. Проверить адрес администратора в `apps/api/.env` и запустить `npm run api:dev`.
2. В другом терминале из корня дважды выполнить `./apps/api/create_rbac_subject.sh < /dev/null`. Сверить ID, `authenticated: true`, владельца Identity, профиль и назначение роли. Одного HTTP 200 от `/me` недостаточно.
3. Запустить `npm run host:dev`, открыть `/{language}/rbac/subject/authentication/email-and-password` для локали проекта и войти с теми же реквизитами. Проверить доступ к административному интерфейсу и своему профилю.

## Performance Considerations

При первом запуске исчезают запрос кода и ожидание почты. Оба поля времени сохраняются при создании Identity без дополнительного обновления. Проверки владельца и роли остаются.

## Migration Notes

Миграции и пересчёт дат не требуются. Обновить API до запуска нового скрипта. Прежний API отклонит регистрацию без кода. В проектах с переопределениями Startup проверить передачу признака оператора и сохранение дат. При откате вернуть согласованные версии API и скрипта. Существующие учётные записи сохраняются, создание новых по старому сценарию снова требует доставки кода.

## References

- [Исходная задача и уточнение](../../tickets/singlepagestartup/ISSUE-387.md)
- [Исследование #387](../../research/singlepagestartup/ISSUE-387.md)
- [Проверка почты при обычной регистрации в #280](../../research/singlepagestartup/ISSUE-280.md)

<!-- Last synced at: 2026-12-19T21:07:47Z -->
