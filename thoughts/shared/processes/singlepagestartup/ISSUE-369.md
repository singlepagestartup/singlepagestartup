---
issue_number: 369
issue_title: "Certbot обновляет сертификат MCP, но Traefik продолжает отдавать просроченную копию"
repository: singlepagestartup
created_at: 2026-12-16T21:39:58Z
last_updated: 2026-12-16T23:12:41Z
status: complete
current_phase: complete
---

# Process Log: ISSUE-369 - Certbot обновляет сертификат MCP, но Traefik продолжает отдавать просроченную копию

## Purpose

Проверка доставки сертификатов в Traefik и входа в MCP для проектов на SPS.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: completed
- Current phase: complete
- [PR #526 вошёл в main](https://github.com/singlepagestartup/singlepagestartup/commit/21d92df1aa6d652016c72da43f62583dd8e9eb05). Задача закрыта, статус в проекте — Done.

## Phase Notes

### Create

- Задача [#369](https://github.com/singlepagestartup/singlepagestartup/issues/369) открыта 6 октября 2026 года. Переход из Triage в Research Needed согласован с владельцем.
- Outputs: `thoughts/shared/tickets/singlepagestartup/ISSUE-369.md`

### Research

- Входной статус GitHub Project — Research Needed.

- Summary: На `5fdfbd6141` Ansible и локальный Traefik 3.7.22 воспроизвели устаревшую копию MCP. Отдельно воспроизведена остановка до перезапуска при отсутствии файла Telegram. Переход на страницу OAuth уже работает.
- Outputs: [Исследование](../../research/singlepagestartup/ISSUE-369.md), [комментарий GitHub](https://github.com/singlepagestartup/singlepagestartup/issues/369#issuecomment-7786899698). Подтверждён статус Research in Review.
- Notes: Прошли 68 тестов Jest, 6 сценариев Bun с изолированным Redis и 8 локальных HTTP-проверок. Выпуск публичных сертификатов и проверка развёрнутых сервисов не проводились.

### Plan

- Исследование одобрено. Каждый проект отдельно применяет Ansible после обновления кода. Массовое изменение существующих установок исключено.
- [План](../../plans/singlepagestartup/ISSUE-369.md) охватывает маршруты Swarm, доставку и проверку TLS, тесты и инструкцию для одной установки. [Комментарий](https://github.com/singlepagestartup/singlepagestartup/issues/369#issuecomment-7787111384). Владелец одобрил три этапа и реализацию до PR без деплоя.

### Implement

- [Ход реализации на момент слияния](https://github.com/singlepagestartup/singlepagestartup/blob/21d92df1aa6d652016c72da43f62583dd8e9eb05/thoughts/shared/handoffs/singlepagestartup/ISSUE-369-progress.md). Исправлена общая доставка сертификатов. Локальные тесты подтвердили замену устаревшей копии, проверку TLS и отсутствие перезапуска при повторе.
- [PR #526](https://github.com/singlepagestartup/singlepagestartup/pull/526), [описание и результаты проверок](../../prs/526_description.md). Коммит `98ba7644b7` проверен относительно `main` на `5fdfbd6141`. Изменения в Paykeeper, checkout и материалах других задач в ветку не вошли.
- На одну установку приходится один комплект путей и сертификатов. При отдельном применении Ansible нужно сверить публичный HTTPS и выполнить проверки MCP из плана.
- В `5b686500b3` каталог инструментов и блокировка получили имя `traefik-certificates`, а проверочный файл HTTP-01 — `certbot-webroot-check`. На localhost проверены повторная установка, блокировка, чтение проверочного файла и удаление инструментов.

## Incident Log

<!-- incident-count: 8 -->

### Incident 1 — Описание браузерного входа устарело

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: В задаче указан ответ 404 при открытии корня. В текущем SPS браузер получает перенаправление.
- **Root Cause**: В снимке `322f9ae35f` ещё нет обработчика из `716c2a2def`.
- **Fix**: Локальные запросы подтвердили 302 для GET и HEAD, 200 для страницы и 404 для POST на корень. Факты SPS и M2commerce разделены в отчёте.
- **Preventive Action**: При сравнении результатов фиксировать ревизию и проверять ожидаемое поведение отдельно от кода перенаправления в примере.
- **References**: `apps/mcp/http.ts:106–138`, `thoughts/shared/prs/338_description.md:34`.

### Incident 2 — Jest остановился при импорте path-to-regexp

- **Phase**: Research
- **Occurrences**: 2
- **Symptom**: Три набора MCP завершились до выполнения тестов на Node 24.11.0 и 24.22.3.
- **Root Cause**: При прямом запуске Jest не получил флаг загрузки ES-модулей из цели Nx.
- **Fix**: На Node 24.22.3 с `node --experimental-vm-modules node_modules/jest/bin/jest.js` прошли все 68 тестов.
- **Preventive Action**: Брать команду для прямого запуска из `nx.json` и проверять версию Node.
- **References**: `nx.json:79`, `thoughts/shared/processes/singlepagestartup/ISSUE-478.md:150–152`.

### Incident 3 — Локальный TLS-клиент не принял тестовую цепочку

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: До проверки срока клиент вернул `Missing Authority Key Identifier`.
- **Root Cause**: В синтетическом сертификате отсутствовал идентификатор ключа издателя.
- **Fix**: Повторно созданы тестовые сертификаты с расширениями AKI, SKI и Key Usage. Клиент отклонил просроченную копию и принял действующую с совпадающим отпечатком после синхронизации и перезапуска.
- **Preventive Action**: Для теста применять полноценную локальную цепочку и сохранять проверку имени и доверия.
- **References**: [Проверка TLS](../../research/singlepagestartup/ISSUE-369.md#что-получил-tls-клиент).

### Incident 4 — Тестовый центр сертификации не создал просроченную пару

- **Phase**: Implement, этап 3
- **Occurrences**: 1
- **Symptom**: Два сценария остановились при создании тестового сертификата.
- **Root Cause**: OpenSSL 3.6.3 отклонил `x509 -days -1`.
- **Fix**: В тесте `cryptography` задаёт начало и конец срока действия явно. Проверки источника и HTTPS отклоняют просроченную пару.
- **Preventive Action**: Создавать временные сертификаты с заданными датами и локальной цепочкой доверия.
- **References**: `tools/deployer/traefik/test_certificates.py`.

### Incident 5 — После замены шаблона перестала открываться ссылка из исследования

- **Phase**: Implement, этап 3
- **Occurrences**: 1
- **Symptom**: Проверка ссылок не нашла прежний файл задания `.sh.j2`.
- **Root Cause**: Исследование ссылалось на файлы рабочего каталога, где реализация уже изменилась.
- **Fix**: Ссылки на исходный код привязаны к исследованной ревизии `5fdfbd6141`.
- **Preventive Action**: В исследованиях указывать ревизию, к которой относятся номера строк.
- **References**: [Исследование](../../research/singlepagestartup/ISSUE-369.md#code-references).

### Incident 6 — Проверка Python обнаружила замечания к стилю и обработке кода возврата

- **Phase**: Implement, этап 3
- **Occurrences**: 1
- **Symptom**: Ruff указал на неявную обработку результата `subprocess.run`, вложенные контексты и порядок импортов.
- **Root Cause**: При ручной проверке кодов возврата был оставлен неявный параметр `check`. Локальная настройка анализатора предполагала более новую версию Python.
- **Fix**: Явно задан `check=False` там, где код возврата проверяется вызывающей стороной. Исправлены контексты, типы исключений и импорты. Проверка для Python 3.10 прошла.
- **Preventive Action**: Проверять совместимость с системным Python на Ubuntu 22.04.
- **References**: `tools/deployer/traefik/`.

### Incident 7 — Версия TLS в проверочном клиенте зависела от окружения

- **Phase**: Implement, проверка PR
- **Occurrences**: 1
- **Symptom**: [Проверка CodeQL](https://github.com/singlepagestartup/singlepagestartup/runs/153852791932) отметила возможное использование TLS 1.0 и 1.1.
- **Root Cause**: Клиент полагался на настройки `ssl.create_default_context()`. Предупреждение не подтверждает соединение по старому протоколу.
- **Fix**: Минимальная версия TLS в клиенте проверки сертификатов задана явно. Поддерживаются TLS 1.2 и более новые версии.
- **Preventive Action**: При настройке проверочного клиента задавать минимальную версию и сохранять проверку цепочки и имени.
- **References**: [Рекомендация CodeQL](https://codeql.github.com/codeql-query-help/python/py-insecure-protocol/), `tools/deployer/traefik/certificates.py`.

### Incident 8 — Изолированная проверка cron не находила Bash

- **Phase**: Implement, уточнение имён при ревью
- **Occurrences**: 1
- **Symptom**: При запуске локальной проверки Python вернул `FileNotFoundError` для `bash`.
- **Root Cause**: Временный `PATH` содержал только подстановки Certbot и Python.
- **Fix**: Проверка через `/bin/bash` подтвердила совпадение путей при установке и продлении.
- **Preventive Action**: При изоляции команд указывать абсолютный путь к оболочке.
- **References**: `tools/deployer/certbot/certbot_renew_ssl_and_update_traefik.sh`.

## Reusable Learnings

- Пропущенный ключ в `.env` и отсутствие переменной при прямом запуске Ansible дают разные входы. Для воспроизведения первого варианта передавать фактические аргументы `certbot.sh`.
- Для локального запуска Ansible Core 2.20.1 подходит временный `ansible.cfg` с секцией `[defaults]`. Путь `/dev/null` отклоняется из-за расширения.
- Изолированный Redis для `tools/dev/mcp-auth.test.ts` готов после `PONG`, который может прийти позже запуска контейнера.
- При `unexpected EOF` от списка элементов Project повторное чтение через `.claude/helpers/get_issue_status.sh` подтвердило статус без повторной записи.
