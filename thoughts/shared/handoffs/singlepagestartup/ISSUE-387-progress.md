---
issue_number: 387
issue_title: "Первый администратор на новой установке"
start_date: 2026-12-19T21:18:00Z
plan_file: thoughts/shared/plans/singlepagestartup/ISSUE-387.md
status: in_progress
---

# Implementation Progress: ISSUE-387

**Started**: 2026-12-19
**Plan**: `thoughts/shared/plans/singlepagestartup/ISSUE-387.md`

## Phase Progress

### Phase 1. Однократная запись через RBAC

- [x] Started: 2026-12-19T23:00:01Z
- [x] Completed: 2026-12-19T23:23:40Z
- [ ] Automated verification: PENDING — пройдены связанные наборы RBAC, полный прогон остаётся открытым.

**Notes**: Пользователь принял пересмотренный план. [Комментарий #387](https://github.com/singlepagestartup/singlepagestartup/issues/387#issuecomment-7876142421) уточняет источник реквизитов. Результаты для HTTP-варианта относятся к [предыдущей ревизии](https://github.com/singlepagestartup/singlepagestartup/blob/5b8e9e9cb6e11864fbbaa1aa8d2b3b7a2bfc1d8b/thoughts/shared/handoffs/singlepagestartup/ISSUE-387-progress.md).

### Phase 2. Локальная установка и развёртывание

- [x] Started: 2026-12-19T23:01:23Z
- [x] Completed: 2026-12-19T23:23:40Z
- [x] Automated verification: PASSED — проверены локальный запуск, Ansible и сценарии Swarm с имитацией Docker.

### Phase 3. Проверка первой установки и инструкции

- [x] Started: 2026-12-19T23:05:59Z
- [x] Completed: 2026-12-19T23:23:40Z
- [x] Automated verification: PASSED — сценарий в tools, повторный seed, выгрузка и проверки изменённых файлов.

## Incident Log

<!-- incident-count: 4 -->

### Incident 1 — Тип контекста Hono в тесте

- **Stage**: Phase 1
- **Occurrences**: 1
- **Symptom**: Проверка типов выдала TS2769 при установке признака оператора.
- **Root Cause**: Тестовый Hono был объявлен без переменной контекста RBAC.
- **Fix**: У тестового приложения явно указан тип переменной RBAC_PRIVILEGED_CONTEXT_KEY.
- **Reusable Pattern**: Проверять тесты TypeScript отдельно от запуска Jest, где отключена диагностика ts-jest.
- **References**: [Тест обработчика](../../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/authentication/email-and-password/registration/index.spec.ts)

### Incident 2 — Списки RBAC возвращают только метаданные

- **Stage**: Phase 2
- **Occurrences**: 1
- **Symptom**: Регистрация вернула 201, в базе появилась Identity, но скрипт не смог найти её и завершился с кодом 1.
- **Root Cause**: В списке Identity доступны только ID и даты. Списки связей также скрывают поля участников. В имитации API на этапе исследования были полные записи.
- **Fix**: Скрипт фильтрует коллекции на сервере. Адрес, провайдера и владельца он сверяет через запросы по ID. Назначение роли ищет по двум точным ID.
- **Reusable Pattern**: Проверять установку через реальное приложение с миграциями и seed. При чтении коллекции учитывать набор полей метаданных.
- **References**: [Формат коллекции](../../../../libs/shared/backend/api/src/lib/output-schema/index.ts#L6), [первый запуск](../../../../tools/testing/first-administrator.test.ts)

### Incident 3 — Нагрузка при запуске полного набора RBAC

- **Stage**: Phase 1
- **Occurrences**: 1
- **Symptom**: При запуске двух процессов Jest система начала активно использовать файл подкачки. В последовательном запуске с лимитом памяти Jest многократно перезапускал процесс.
- **Root Cause**: В доступную память не помещался полный прогон вместе с другими процессами на машине.
- **Fix**: Остановлены только процессы проверки #387. Наборы для регистрации, Identity и личного профиля прошли по отдельности. Полный набор остался непроверенным.
- **Reusable Pattern**: На загруженной машине запускать связанные с задачей наборы по путям в одном процессе и следить за расходом памяти.
- **References**: [Конфигурация Jest](../../../../nx.json#L79), [план проверок](../../plans/singlepagestartup/ISSUE-387.md#testing-strategy)

### Incident 4 — Окружение дочерних процессов в тестах

- **Stage**: Phase 2
- **Occurrences**: 1
- **Symptom**: TypeScript отклонил вызовы `spawnSync` с неполным `ProcessEnv`, хотя тесты Bun прошли.
- **Root Cause**: Типы Next.js требуют `NODE_ENV`. Тесты передают процессам только явно выбранные переменные, чтобы не раскрыть рабочие реквизиты.
- **Fix**: В окружение дочерних процессов добавлено `NODE_ENV=test`. Проверка 17 файлов TypeScript прошла.
- **Reusable Pattern**: Проверять типы окружения отдельно от выполнения тестов. Передавать дочернему процессу только нужные переменные.
- **References**: [Проверка генератора](../../../../tools/dev/create-env.test.ts), [проверка развёртывания](../../../../tools/dev/deploy-credentials.test.ts).

## Summary

### Changes Made

Команда после seed читает локальный файл или временные секреты Swarm. Внутренний сервис RBAC создаёт Subject, парольную Identity, профиль, права и отметку в одной транзакции PostgreSQL. Внешний маршрут регистрации требует код и при наличии ключа оператора.

### Что проверено

- Миграции и seed выполнены на новой локальной PostgreSQL с Redis. Прямой запуск с закрытым stdin создал администратора без работающих API и Host. Повтор из каталога API вернул `already-initialized`. Подключение от суперпользователя отклонено.
- `npm run test:framework:first-admin` дважды прошёл 132 проверки. Из трёх одновременных процессов один создал учётную запись. Проверены откат в четырёх точках, равенство дат, вход, смена пароля, отзыв роли и удаление. На заполненной базе тест завершился до записи.
- Повторный seed сохранил владельца, хеш, права, профиль и отметку. Выгрузка десяти репозиториев во временный каталог исключила данные владельца и отметку.
- Прошли 63 модульных теста RBAC в пяти наборах, 8 интеграционных проверок регистрационного кода и 3 сценария #280. Подлинный ключ оператора без кода не разрешает регистрацию.
- Прошли 55 тестов `npm run database:test`, 15 проверок запуска, проверка синтаксиса Ansible и локальная передача тестовой пары через stdin с сохранением специальных символов. Состояния Swarm проверены с имитацией Docker.
- Прошли сборка API через Bun, `bash -n`, проверка размещения, TypeScript, ESLint, Prettier, `git diff --check` и проверка импортов SDK в 19 исходных файлах.

### Ограничения проверок

Полный набор RBAC требует отдельного прогона при достаточном объёме памяти. Общая проверка SDK обнаружила 4587 нарушений в других файлах. Страница входа не загрузилась в Chromium за 135 секунд. Повторный запрос к локальному Host также завершился по тайм-ауту. Требуется проверить вход через интерфейс, установку в GitHub Actions на стенде Swarm, очистку секретов и повторный деплой с новым образом.

### Pull Request

- [x] PR created: [черновик PR #547 в main](https://github.com/singlepagestartup/singlepagestartup/pull/547)
- [x] PR number: 547

### Final Status

- [x] All phases implemented
- [ ] All automated verification passed
- [ ] Manual verification confirmed
- [ ] Issue marked as Done

**Last updated**: 2026-12-19T23:26:52Z
