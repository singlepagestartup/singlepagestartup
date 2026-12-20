# Issue #387: Fresh install: в Getting Started пропущено создание bootstrap-администратора

- URL: https://github.com/singlepagestartup/singlepagestartup/issues/387
- Status: OPEN · Research Needed (при получении)
- Created: 2026-11-09T14:52:43Z

## Problem to solve

После установки по `GETTING_STARTED.md` инфраструктура, миграции, seeding и API работают, но вход с bootstrap-логином и паролем из `apps/api/.env` возвращает HTTP 401. Краткая инструкция не содержит шага создания администратора.

Проверено на свежем downstream checkout без прежней базы, upstream `a899c5a7d178f23f7255afc675ef9ce3068df89a`, 2026-11-09. Среда: macOS arm64, Node 24.11.0, npm 11.6.1, Bun 1.3.6, Docker Desktop.

## Key details

### Воспроизведение

1. Выполнить `npm install`, `./up.sh`, `npx nx run api:db:seed`.
2. Запустить `npm run api:dev`.
3. Отправить `POST /api/rbac/subjects/authentication/email-and-password/authentication` с полем формы `data`, содержащим JSON с `login` и `password` из `RBAC_SUBJECT_IDENTITY_EMAIL` / `RBAC_SUBJECT_IDENTITY_PASSWORD`.

Результат: HTTP 401, `Authentication error. Invalid credentials`. После штатного seeding в новой базе было 0 записей в `sps_rc_identity` и 0 в `sps_rc_subject`; роли уже существовали. Миграции завершились успешно, проверка consistency покрыла 159 из 159 ресурсов.

## Implementation notes

### Причина и рабочий обход

[`apps/api/create_env.sh`](https://github.com/singlepagestartup/singlepagestartup/blob/a899c5a7d178f23f7255afc675ef9ce3068df89a/apps/api/create_env.sh) генерирует пароль и печатает «Bootstrap admin», но создание пользователя выполняет отдельный `apps/api/create_rbac_subject.sh`. Этот шаг упомянут в разделе ротации секретов deployer README, а в [основной инструкции установки](https://github.com/singlepagestartup/singlepagestartup/blob/a899c5a7d178f23f7255afc675ef9ce3068df89a/GETTING_STARTED.md) и разделе Installation and Setup корневого README его нет.

При работающем API команда:

```bash
(cd apps/api && bash create_rbac_subject.sh)
```

успешно создала пользователя и назначила роль admin. Повторная проверка дала HTTP 201 на вход и HTTP 200 на `/api/rbac/subjects/authentication/me`. Скрипту нужен `jq`.

### Ожидаемый результат

- В обеих инструкциях установки есть полный порядок: инфраструктура и миграции → seed → API → создание администратора → Host.
- Указаны зависимость `jq`, расположение bootstrap-реквизитов и требование работающего API.
- Свежая установка по инструкции заканчивается проверенным входом администратора.

Это пробел в инструкции bootstrap, а не отказ Postgres, Redis или миграций. Пароли, токены и содержимое env в issue не включены.

## References

- [Версия фреймворка из отчёта](https://github.com/singlepagestartup/singlepagestartup/commit/a899c5a7d178f23f7255afc675ef9ce3068df89a)
- [Installation and Setup](../../../../README.md#installation-and-setup)
- [Скрипт создания администратора](../../../../apps/api/create_rbac_subject.sh)
- [Ротация секретов](../../../../tools/deployer/README.md#rotating-the-secrets-of-a-deployment-that-already-bootstrapped)

## Comments

На момент получения комментариев нет.

## Уточнение при планировании

Источник — ответы пользователя по #387 от 19 декабря 2026 года после [исследования](https://github.com/singlepagestartup/singlepagestartup/issues/387#issuecomment-7874286833).

После подготовки базы и запуска API одной команды `./apps/api/create_rbac_subject.sh` должно хватать для создания администратора с личным профилем. Скрипт использует реквизиты из `apps/api/.env` и передаёт `X-RBAC-SECRET-KEY` на существующий маршрут регистрации. При проверенном ключе оператор подтверждает адрес при создании новой Identity. Значение `emailVerifiedAt` точно совпадает с её `createdAt`. Аккаунт сразу доступен для входа.

Для этого шага не нужны Host, Amazon SES, отправка письма или ручной ввод кода. Обычные пользователи по-прежнему подтверждают адрес кодом. Повторный запуск с теми же данными сохраняет пользователя, пароль, обе даты и одну связь с ролью `admin`.

Дополнение при утверждении плана — сквозной BDD-сценарий в `tools` воспроизводит первый запуск фреймворка. До запуска нет Identity, пользователей и назначений роли администратора. После команды тест проверяет созданные записи и вход.

## Уточнение при реализации

Владелец заменил первоначальную схему регистрации через API на внутреннюю операцию RBAC после seed. При наличии пары в окружении команда работает без дополнительного флага. Она выбирает парольную Identity по почте, сохраняет её действующий пароль, восстанавливает назначения ролей и профиль. Если связь с Subject потеряна, создаётся новый Subject. Если удалена сама Identity, создаются оба объекта с паролем из конфигурации. Старая учётная запись и её права остаются для проверки оператором.
