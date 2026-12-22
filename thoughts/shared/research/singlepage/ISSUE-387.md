---
date: 2026-12-19T20:35:45Z
researcher: flakecode
git_commit: 1a3b0c5a60accebd568140fa599ee9e69947378d
branch: codex/issue-387
repository: singlepagestartup
topic: "Fresh install: в Getting Started пропущено создание bootstrap-администратора"
tags: [research, codebase, installation, rbac, notification, host]
status: complete
last_updated: 2026-12-19
last_updated_by: flakecode
---

# Research: первый вход администратора после установки SPS

**Date**: 2026-12-19T20:35:45Z

**Researcher**: flakecode

**Git Commit**: 1a3b0c5a60accebd568140fa599ee9e69947378d

**Branch**: codex/issue-387

**Repository**: singlepagestartup

## Research Question

Почему в [#387](https://github.com/singlepagestartup/singlepagestartup/issues/387) вход по реквизитам из `apps/api/.env` вернул HTTP 401 после успешных миграций и загрузки начальных данных? Какие условия нужны для первого входа в текущей версии фреймворка?

## Summary

Генератор записывает адрес и пароль для будущего администратора. Начальные данные дают проекту роль `admin`. Пользователь получает эту роль отдельно, через [скрипт создания администратора](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/apps/api/create_rbac_subject.sh#L483). Обе корневые инструкции заканчивают запуск приложений без этого шага.

После [#280](https://github.com/singlepagestartup/singlepagestartup/commit/5857fb950514bc100cd71e381ba5a38e83377a0f) первая регистрация требует кода из письма. Host формирует письмо до создания учётной записи, поэтому порядок «сначала администратор, затем Host» из ноябрьского отчёта устарел. Для уже зарегистрированной учётной записи с паролем скрипт пропускает отправку кода.

## Detailed Findings

### Где расходятся инструкции

| Источник                                                                                                                                                | Что видит разработчик                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [GETTING_STARTED.md:33–56](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/GETTING_STARTED.md#L33) | После `./up.sh` загрузка данных описана как опция для примеров. Далее идут API и Host. Нет шага создания администратора и проверки входа.                |
| [README.md:550–605](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/README.md#L550)                | После `./up.sh` отдельно указан уже выполненный `./migrate.sh`. Загрузка данных тоже необязательна. Дальше перечислены только API и Host.                |
| [apps/api/README.md:151–173](../../../../apps/api/README.md#creating-an-administrator)                                                                  | Указаны команда из корня, доступ к ящику, Amazon SES, Host, общий ключ, повторный запуск и работа без терминала.                                         |
| [tools/deployer/README.md:1373–1401](../../../../tools/deployer/README.md#upgrading-password-registration)                                              | При обновлении проверяются права на регистрацию, доступность Host, шаблоны проекта, один и тот же пользователь и одна связь с ролью после двух запусков. |

Краткая инструкция также указывает старые версии инструментов. [Корневой манифест](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/package.json#L311) задаёт Node.js `^24.15.0` и npm `>=11 <13`, [Bun закреплён на 1.4.4](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/package.json#L138). Эти отличия сами по себе не объясняют 401 из отчёта.

### Что появляется в новой установке

1. [up.sh:2–10](../../../../up.sh#L2) создаёт окружение, запускает PostgreSQL и Redis и вызывает `api:db:migrate`. [Nx](../../../../apps/api/project.json#L77) запускает `bash migrate.sh` без аргумента `seed`. Только [явный аргумент](../../../../migrate.sh#L29) добавляет загрузку данных к этому скрипту. Обычная отдельная команда — `npx nx run api:db:seed`.
2. [Генератор API](../../../../apps/api/create_env.sh#L123) сохраняет `RBAC_SUBJECT_IDENTITY_EMAIL` и `RBAC_SUBJECT_IDENTITY_PASSWORD`. По умолчанию адрес — `admin@example.com`, пароль генерируется. Сообщение `Bootstrap admin` подтверждает запись настроек. Существующий [файл сохраняется](../../../../apps/api/create_env.sh#L9). [Запуск API](../../../../apps/api/server.ts#L43) не создаёт администратора.
3. Seed обрабатывает [модели](../../../../apps/api/src/db/seed.ts#L161) и [связи](../../../../apps/api/src/db/seed.ts#L331) RBAC. При выключенном импорте [репозиторий пропускает сущность](../../../../libs/shared/backend/api/src/lib/repository/database/index.ts#L824). Для [Identity](../../../../libs/modules/rbac/models/identity/backend/app/api/src/lib/configuration.ts#L22), [Subject](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/configuration.ts#L22), [их связи](../../../../libs/modules/rbac/relations/subjects-to-identities/backend/app/api/src/lib/configuration.ts#L21) и [назначений ролей](../../../../libs/modules/rbac/relations/subjects-to-roles/backend/app/api/src/lib/configuration.ts#L19) выключены и экспорт, и импорт.
4. Стандартные данные содержат [роль admin](../../../../libs/modules/rbac/models/role/backend/repository/database/src/lib/data/655565a6-37b0-4b99-9860-0ceff611797d.json#L3) и [разрешение на запрос кода по `POST …/registration/code`](../../../../libs/modules/rbac/models/permission/backend/repository/database/src/lib/data/3dc6c998-44b8-4783-8984-f2b38742b7d5.json#L6). Сам вход и завершение регистрации [обрабатываются отдельно](../../../../libs/middlewares/src/lib/is-authorized/routes/singlepage.ts#L25). В стандартной установке на пустой базе эти данные нужны до запуска скрипта. Он [сначала ищет роль admin](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/apps/api/create_rbac_subject.sh#L214). При регистрации [доступна](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/accounts.ts#L88) только роль [user](../../../../libs/modules/rbac/models/role/backend/repository/database/src/lib/data/cd9c0bb9-1084-404a-a5fc-ac3cd1f78dc6.json#L3).

Identity хранит способ входа, Subject обозначает пользователя, которому назначают права. [Проверка пароля](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/libs/modules/rbac/models/identity/backend/app/api/src/lib/service/singlepage/index.ts#L488) даёт одинаковую ошибку для неизвестного адреса и неверного пароля. В исходном случае автор проверил отсутствие записей. Сам по себе код 401 не различает эти причины. [Гостевая сессия](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/init.ts#L60) может создать Subject до регистрации, поэтому количество пользователей тоже не доказывает наличие администратора.

### Что требуется при первом запуске скрипта

Для стандартной локальной установки порядок зависит от готовности сервисов. После `npm install`, `./up.sh` и `npx nx run api:db:seed` нужны доступный ящик и настройки отправки в окружении API. Во время выполнения `./apps/api/create_rbac_subject.sh` из корня уже работают `npm run api:dev` и `npm run host:dev` в отдельных терминалах.

- [Скрипт:6–40](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/apps/api/create_rbac_subject.sh#L6) читает `apps/api/.env` относительно своего пути. Использует Bash, `curl`, `jq`, `API_SERVICE_URL` (локально `http://localhost:4000`), адрес, пароль и закрытый `RBAC_SECRET_KEY`. Для новой записи нужен [интерактивный ввод](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/apps/api/create_rbac_subject.sh#L305). В автоматическом запуске требуется уже зарегистрированная учётная запись с подходящим паролем.
- API вызывает [генератор HTML на Host](../../../../libs/modules/notification/models/template/backend/app/api/src/lib/service/singlepage/index.ts#L185) по `NEXT_PUBLIC_HOST_SERVICE_URL` ([локально](../../../../libs/shared/utils/src/lib/envs/host.ts#L19) `http://localhost:3000`). [Host проверяет тот же закрытый ключ](../../../../apps/host/app/api/email-generator/index.html/route.tsx#L8). [Локальный генератор](../../../../apps/host/create_env.sh#L8) добавляет его в `apps/host/.env.development.local`, сохраняя уже заданное значение.
- [Notification](../../../../libs/modules/notification/models/notification/backend/app/api/src/lib/service/singlepage/index.ts#L120) отправляет письмо через Amazon SES. Генератор окружения API не заполняет [параметры](../../../../libs/shared/utils/src/lib/envs/third-party-services.ts#L1) `AWS_REGION`, `AWS_SES_FROM_EMAIL`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`. Нужны рабочий отправитель, [разрешения](../../../../tools/deployer/aws/ses_policy.j2#L7) `ses:GetSendQuota` и `ses:SendRawEmail`, доступная квота и [хранилище для лимитов](../../../../libs/shared/third-parties/src/lib/aws/simple-email-service/index.ts#L181) (локально Redis).
- После принятия письма провайдером [RBAC активирует запрос](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/email-and-password/verification-delivery.ts#L69). HTTP 202 подтверждает этот этап. Получатель вводит шесть цифр из письма в терминале. Код действует десять минут. [Регистрация](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/email-and-password/registration.ts#L96) проверяет код, создаёт Identity и связывает её с Subject.

### Как отличить успешный вход от работающего API

Скрипт [входит по паролю и запрашивает текущего пользователя](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/apps/api/create_rbac_subject.sh#L176). Без токена [`GET /api/rbac/subjects/authentication/me`](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/authentication/me.ts#L18) тоже возвращает HTTP 200, но с `data: null`. При входе скрипт требует `authenticated: true` и [сверяет ID с владельцем Identity](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/apps/api/create_rbac_subject.sh#L375). Затем он [создаёт недостающую связь с admin](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/apps/api/create_rbac_subject.sh#L422), снова входит и [проверяет связь отдельным запросом](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/apps/api/create_rbac_subject.sh#L452).

Признак успеха — код завершения 0 и строка `OK: <email> has admin role on subject <id>`. При повторном запуске с теми же данными сообщение `Admin role is already assigned.` сопровождается тем же ID. Скрипт проверяет наличие связи, но не подсчитывает уже существующие дубликаты.

### Что проверяет API при запросе с ключом

В [цепочке API](../../../../apps/api/app.ts#L128) проверка ключа предшествует обработчику регистрации. [Middleware авторизации](../../../../libs/middlewares/src/lib/is-authorized/index.ts#L67) устанавливает `RBAC_PRIVILEGED_CONTEXT_KEY` для текущего запроса при совпадении ключа. [Обработчик регистрации](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/authentication/email-and-password/registration/index.ts#L23) требует `challengeId` и `code` у каждого вызывающего. [Сервис регистрации](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/email-and-password/registration.ts#L75) проверяет их повторно.

В локальном приложении Hono с middleware авторизации и обработчиком регистрации проверены три запроса без кода. Запросы без ключа, с неверным и с верным тестовым ключом вернули HTTP 400 до вызова сервиса. Только у последнего запроса был признак оператора. Передача `privileged`, `operator` и `emailVerifiedAt` в теле запроса результата не изменила. Сервис в этой проверке заменён тестовой функцией. В четырёх наборах Jest для обработчика, аутентификации, Identity и владения профилем прошёл 51 тест на исходной ревизии.

[Схема Identity](../../../../libs/modules/rbac/models/identity/backend/repository/database/src/lib/index.ts#L5) исключает `emailVerifiedAt` из обычной записи и ответа. [Сервис Identity](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/libs/modules/rbac/models/identity/backend/app/api/src/lib/service/singlepage/index.ts#L232) при регистрации с паролем передаёт текущее время в [одну вставку](../../../../libs/modules/rbac/models/identity/backend/app/api/src/lib/repository.ts#L102). У [поля createdAt](../../../../libs/modules/rbac/models/identity/backend/repository/database/src/lib/fields/singlepage.ts#L8) своё значение по умолчанию в PostgreSQL. Оно хранится без часового пояса, а `emailVerifiedAt` — с часовым поясом. Совпадение этих дат сейчас не гарантировано.

При [завершении регистрации и входа](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/index.ts#L823) сервис Subject проверяет [личный профиль и права владельца](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/profile/ownership.ts#L246). [Восстановление пароля](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/authentication/email-and-password/forgot-password.ts#L34) использует адрес связанной Identity и не проверяет дату подтверждения перед отправкой.

## Code References

| Проверка                            | Источник и границы                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Восемь локальных сценариев для #387 | Неизменённый [скрипт](https://github.com/singlepagestartup/singlepagestartup/blob/1a3b0c5a60accebd568140fa599ee9e69947378d/apps/api/create_rbac_subject.sh#L483), Bash 3.2, jq 1.7.1, временные вымышленные реквизиты и HTTP-имитация API на `127.0.0.1`. При создании через псевдотерминал был один запрос назначения роли, при повторе без терминала — ноль. Оба раза было по два входа и две проверки `/me`. |
| Ошибки в тех же восьми сценариях    | Отсутствие роли, запуск новой регистрации без терминала, ошибка отправки, отказ при входе, несовпадение владельца и отсутствие сохранённой связи дали код завершения 1. Пароль, код и токен не появились в выводе. Временный файл удалён.                                                                                                                                                                       |
| Существующие тесты                  | [Сценарии API](../../../../apps/api/specs/scenario/test-utils/registration.ts#L12) подменяют доставку. [Браузерные проверки](../../../../tools/testing/browser-servers.ts#L12) принимают письма на локальном имитаторе SES. [Сценарный запуск](../../../../tools/testing/test-scenario-issue.sh#L213) вызывает скрипт только при `SCENARIO_ENSURE_SUBJECT=1`.                                                   |

## Architecture Documentation

В стандартном SPS регистрацией и правами управляет RBAC. Notification отвечает за письмо, Host формирует HTML. Скрипт связывает эти действия через API. [Порядок зависимостей модулей](../../../../.agents/contracts/engineering/module-dependencies.md#applications-and-infrastructure) отделяет приложения от бизнес-модулей. Дочерние проекты могут менять [реализацию регистрации в Startup](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/service/startup/authentication/email-and-password/registration.ts#L1), [шаблоны писем](../../../../libs/modules/notification/models/template/README.md#email-verification-codes) и [права на запрос кода](../../../../libs/modules/rbac/models/subject/README.md#password-registration-and-existing-installations). Назначение прав конкретному владельцу происходит в его установке.

## Historical Context (from thoughts/)

В [отчёте от 9 ноября](../../tickets/singlepage/ISSUE-387.md) автор получил 201 при входе и 200 от `/me` на ревизии `a899c5a7d1` после запуска скрипта. [Проверка #280](../../handoffs/singlepage/ISSUE-280-progress.md#L201) использовала локальный терминал на тестовых данных. [Разбор #387 от 18 декабря](2026-12-18-issue-triage.md#L69) учитывает новое требование к Host и почте.

## Related Research

- [#280 — подтверждение почты при регистрации](ISSUE-280.md)
- [#310 — одинаковый ответ при ошибке входа](ISSUE-310.md)
- [#524 — сессии и повторный вход](ISSUE-524.md)

## Open Questions

На исходной ревизии остаются непроверенными доставка письма в ящик, назначение роли и вход через интерфейс в новой установке дочернего проекта. В [уточнённой задаче](../../tickets/singlepage/ISSUE-387.md#уточнение-при-планировании) критерий первого запуска — успешное создание администратора с отключённой отправкой почты. Локальная проверка охватывала поведение скрипта при заданных ответах API. Она не создавала реальных пользователей и не отправляла писем.

## Проверка на новой установке

Ниже приведены результаты [первой версии PR](https://github.com/singlepagestartup/singlepagestartup/blob/583d77faa99ca27ff40fc1ca2c735f6509d709e2/tools/testing/first-administrator.test.ts), в которой скрипт обращался к HTTP API. В [принятом плане](../../plans/singlepage/ISSUE-387.md) установку перенесли в сервис RBAC.

При реализации #387 [сквозной тест](../../../../tools/testing/first-administrator.test.ts) выявил расхождение с имитацией API. Для запросов списка действует [схема метаданных](../../../../libs/shared/backend/api/src/lib/output-schema/index.ts#L6). У Identity в списке нет адреса и провайдера, у связей нет ID участников. Скрипт получал HTTP 201 при регистрации, но не находил созданную запись. В той версии он [фильтрует коллекции на сервере](https://github.com/singlepagestartup/singlepagestartup/blob/583d77faa99ca27ff40fc1ca2c735f6509d709e2/apps/api/create_rbac_subject.sh#L233) и проверяет нужные поля по ID.

На новой локальной базе после миграций и штатного seed была роль `admin`. Пользователей, Identity и назначений роли не было. При выключенном Host и без настройки SES два запуска скрипта создали одну учётную запись с личным профилем и одним назначением `admin`. У Identity совпали `emailVerifiedAt` и `createdAt`. Оба запуска завершились успешным входом с тем же ID.
