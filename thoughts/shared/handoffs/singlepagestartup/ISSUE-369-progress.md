---
issue_number: 369
issue_title: "Certbot обновляет сертификат MCP, но Traefik продолжает отдавать просроченную копию"
start_date: 2026-12-16T21:59:15Z
plan_file: thoughts/shared/plans/singlepagestartup/ISSUE-369.md
status: complete
completed_date: 2026-12-16T22:16:27Z
---

# Implementation Progress: ISSUE-369 - Доставка сертификатов в Traefik

**Started**: 2026-12-17
**Plan**: [План](../../plans/singlepagestartup/ISSUE-369.md)

## Phase Progress

### Phase 1: Адреса и регистрация

- [x] Started: 2026-12-16T21:59:15Z
- [x] Completed: 2026-12-16T22:00:48Z
- [x] Automated verification: PASSED. Проверены четыре варианта поддомена MCP, первая регистрация, отключённые сервисы, конфликты путей и Cloudflare. Docker CLI прочитал метки из локального имитатора Swarm.

**Notes**: Область изменений ограничена общим deployer. После исследования в GitHub добавлена согласованная структура плана.

### Phase 2: Синхронизация и проверка HTTPS

- [x] Started: 2026-12-16T22:00:48Z
- [x] Completed: 2026-12-16T22:02:21Z
- [x] Automated verification: PASSED. Traefik 3.7 в локальном Docker отдал ожидаемый сертификат после одной смены процесса. Проверены повтор без изменений, откат файлов, повтор после отказа Swarm, ошибки имени, доверия, срока и отпечатка.

### Phase 3: Проверки и инструкция

- [x] Started: 2026-12-16T22:02:21Z
- [x] Completed: 2026-12-16T22:12:31Z
- [x] Automated verification: PASSED. 13 тестов deployer, 2 проверки конфигурации MCP, 68 тестов Jest, 6 сценариев Bun с изолированным Redis и 8 локальных HTTP-проверок. Пройдены Ruff, bash -n, синтаксис шести playbook и повторная локальная установка файлов во временный каталог (changed=0).

## Incident Log

<!-- incident-count: 5 -->

### Incident 1 — Тестовый центр сертификации не создал просроченную пару

- **Phase**: Implement, этап 3
- **Occurrences**: 1
- **Symptom**: Два сценария остановились при создании тестового сертификата.
- **Root Cause**: OpenSSL 3.6.3 отклонил `x509 -days -1`.
- **Fix**: В тесте `cryptography` задаёт начало и конец срока действия явно. Проверки источника и HTTPS отклоняют просроченную пару.
- **Preventive Action**: Создавать временные сертификаты с заданными датами и локальной цепочкой доверия.
- **References**: `tools/deployer/traefik/test_certificates.py`.

### Incident 2 — После замены шаблона перестала открываться ссылка из исследования

- **Phase**: Implement, этап 3
- **Occurrences**: 1
- **Symptom**: Проверка ссылок не нашла прежний файл задания `.sh.j2`.
- **Root Cause**: Исследование ссылалось на файлы рабочего каталога, где реализация уже изменилась.
- **Fix**: Ссылки на исходный код привязаны к исследованной ревизии `5fdfbd6141`.
- **Preventive Action**: В исследованиях указывать ревизию, к которой относятся номера строк.
- **References**: [Исследование](../../research/singlepagestartup/ISSUE-369.md#code-references).

### Incident 3 — Проверка Python обнаружила замечания к стилю и обработке кода возврата

- **Phase**: Implement, этап 3
- **Occurrences**: 1
- **Symptom**: Ruff указал на неявную обработку результата `subprocess.run`, вложенные контексты и порядок импортов.
- **Root Cause**: При ручной проверке кодов возврата был оставлен неявный параметр `check`. Локальная настройка анализатора предполагала более новую версию Python.
- **Fix**: Явно задан `check=False` там, где код возврата проверяется вызывающей стороной. Исправлены контексты, типы исключений и импорты. Проверка для Python 3.10 прошла.
- **Preventive Action**: Проверять совместимость с системным Python на Ubuntu 22.04.
- **References**: `tools/deployer/traefik/`.

### Incident 4 — Версия TLS в проверочном клиенте зависела от окружения

- **Phase**: Implement, проверка PR
- **Occurrences**: 1
- **Symptom**: [Проверка CodeQL](https://github.com/singlepagestartup/singlepagestartup/runs/153852791932) отметила возможное использование TLS 1.0 и 1.1.
- **Root Cause**: Клиент полагался на настройки `ssl.create_default_context()`. Предупреждение не подтверждает соединение по старому протоколу.
- **Fix**: Минимальная версия TLS в клиенте проверки сертификатов задана явно. Поддерживаются TLS 1.2 и более новые версии.
- **Preventive Action**: При настройке проверочного клиента задавать минимальную версию и сохранять проверку цепочки и имени.
- **References**: [Рекомендация CodeQL](https://codeql.github.com/codeql-query-help/python/py-insecure-protocol/), `tools/deployer/traefik/certificates.py`.

### Incident 5 — Изолированная проверка cron не находила Bash

- **Phase**: Implement, уточнение имён при ревью
- **Occurrences**: 1
- **Symptom**: При запуске локальной проверки Python вернул `FileNotFoundError` для `bash`.
- **Root Cause**: Временный `PATH` содержал только подстановки Certbot и Python.
- **Fix**: Проверка через `/bin/bash` подтвердила совпадение путей при установке и продлении.
- **Preventive Action**: При изоляции команд указывать абсолютный путь к оболочке.
- **References**: `tools/deployer/certbot/certbot_renew_ssl_and_update_traefik.sh`.

## Summary

### Changes Made

- В `5b686500b3` каталог инструментов и блокировка получили имя `traefik-certificates`, а проверочный файл HTTP-01 — `certbot-webroot-check`. На localhost проверены повторная установка, блокировка, чтение проверочного файла и удаление инструментов.
- Доставка при установке и продлении учитывает реальные службы Swarm и регистрацию в Traefik. Проверка SNI выполняется при каждом запуске.
- [Инструкция для одной установки](../../../../tools/deployer/README.md#upgrade-one-existing-lets-encrypt-installation) описывает резервное копирование, применение Ansible, проверку и откат.
- Проверки на сервере и работа с публичными сертификатами исключены по решению владельца. Ручные пункты в плане остаются открытыми.

### Pull Request

- [x] PR created: [Синхронизация сертификатов Traefik](https://github.com/singlepagestartup/singlepagestartup/pull/526)
- [x] PR number: 526

### Final Status

- [x] All phases completed
- [x] All automated verification passed
- [ ] Issue marked as Done (после слияния)

**Last updated**: 2026-12-16T22:36:36Z
