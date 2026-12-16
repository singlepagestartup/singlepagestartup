---
date: 2026-12-17T00:45:47+03:00
researcher: flakecode
git_commit: 5fdfbd6141c98c4b2adc075f7f3e9a1d618546ee
branch: main
repository: singlepagestartup
topic: "Certbot обновляет сертификат MCP, но Traefik продолжает отдавать просроченную копию"
tags: [research, codebase, deployer, certbot, traefik, tls, mcp, oauth]
status: complete
last_updated: 2026-12-17
last_updated_by: flakecode
---

# Research: Certbot обновляет сертификат MCP, но Traefik продолжает отдавать просроченную копию

- **Date**: 2026-12-17
- **Researcher**: flakecode
- **Git Commit**: `5fdfbd6141c98c4b2adc075f7f3e9a1d618546ee`
- **Branch**: `main`
- **Repository**: `singlepagestartup`

## Research Question

Почему клиент может получить просроченный сертификат после успешного продления? Какие установки SPS затрагивает [#369](https://github.com/singlepagestartup/singlepagestartup/issues/369), как соотносятся маршруты и сертификаты и что уже работает при входе в MCP?

## Summary

Certbot хранит свежий сертификат в `/etc/letsencrypt/live/`. Traefik читает отдельную копию из `/home/code/certs/`. Если поддомен MCP пропущен или пуст, установщик создаёт сервис `mcp.example.com`, а ежедневный скрипт повторно копирует пару файлов `example.com`. Если остальные файлы доступны, скрипт завершается успешно. Перезапущенный Traefik снова загружает старую копию MCP. Это воспроизведено локально на текущем `main`.

Проверка охватывает прямой HTTPS через Traefik с сертификатами Let’s Encrypt. При явно заданном `mcp` или `agents` адреса совпали. В примере конфигурации указаны `mcp` и `USE_CLOUDFLARE_SSL=true`, при котором установщик пропускает Certbot (`tools/deployer/.env.example:24–28,163`). Число затронутых установок неизвестно.

Генератор включает в скрипт все шесть сервисов независимо от состава проекта. В локальном прогоне скрипт остановился на отсутствующем файле Telegram до обновления Traefik. Вход через браузер уже работает в SPS. Обновление образа приложения не меняет серверное расписание и список копирования.

## Detailed Findings

### От настройки до ежедневного задания

1. `tools/deployer/get_env.sh:3–25` возвращает пустую строку для отсутствующего ключа в существующем файле и для `KEY=`. `mcp.sh:15–24,72–99` подставляет `mcp`, формирует `SERVICE_URL` и передаёт его в `domain.sh`. Тот же адрес используют клиентские настройки и публикация DNS (`tools/mcp/client-configs.ts:360`, `tools/deployer/mcp_dns_aid.sh:34–46`).
2. `tools/deployer/certbot.sh:14–45` передаёт в Ansible исходные поддомены через `-e`. В `tools/deployer/certbot/generate_certbot_renew_script.yaml:6–27` каждый пустой поддомен превращается в `DOMAIN`. Наличие сервиса и повторение адреса на список не влияют.
3. Генератор записывает `/home/code/certbot_renew_ssl_and_update_traefik.sh` и назначает запуск от root в 04:00 по времени сервера. Вывод попадает в `/var/log/letsencrypt/renew.log`. При генерации скрипт не запускается (`:29–41`).
4. Шаблон `tools/deployer/certbot/certbot_renew_ssl_and_update_traefik.sh.j2:2–15` выполняет `certbot renew`, затем по очереди копирует `fullchain.pem` и `privkey.pem` для каждого имени и вызывает `docker service update --force traefik_traefik`. Даже без изменений команда обновления выполняется. При первой ошибке `set -e` останавливает скрипт. Уже выполненные копирования сохраняются. Скрипт не проверяет, какой сертификат сервер отдаёт клиенту.

### Локальное воспроизведение

В проверке с Ansible Core 2.20.1 скрипты `mcp.sh` и `certbot.sh` читали один временный файл конфигурации с `DOMAIN=example.com` и пустым поддоменом Host. Перехвачены аргументы вызовов `domain.sh` и `ansible-playbook`. На localhost выполнены исходные задачи `set_fact` и `template` с записью во временный каталог, без повышения прав и установки cron. В сгенерированном Bash вызовы Certbot и Swarm заменены заглушками, копирование выполнялось в тестовые каталоги. Для всех записей списка исходные файлы были доступны, кроме отдельного сценария с Telegram.

| `MCP_SERVICE_SUBDOMAIN` в файле | Установщик MCP       | Третья запись генератора | Пара MCP после запуска |
| ------------------------------- | -------------------- | ------------------------ | ---------------------- |
| Ключ отсутствует                | `mcp.example.com`    | `example.com`            | Старая, код 0          |
| Пустая строка                   | `mcp.example.com`    | `example.com`            | Старая, код 0          |
| `mcp`                           | `mcp.example.com`    | `mcp.example.com`        | Новая, код 0           |
| `agents`                        | `agents.example.com` | `agents.example.com`     | Новая, код 0           |

При прямом вызове Ansible без переменной текущий playbook завершается с кодом 2 и сообщением `'MCP_SERVICE_SUBDOMAIN' is undefined`. Через `certbot.sh` ключ всегда передаётся, в том числе с пустым значением.

В контрольном прогоне с выражением `default('mcp', true)` из [изменения M2commerce](https://github.com/flakecode/m2commerce/commit/64c0d2e143e88b7e20ff44153fa0ffe911687c20) во временной копии переменных все четыре строки дали нужную пару. Прямой вызов без переменной также прошёл. В обоих вариантах при отсутствии `tg.example.com/fullchain.pem` скрипт завершился с кодом 1 до копирования следующего сертификата и перезапуска. При повторном запуске без изменений оба варианта запросили перезапуск.

### Что получил TLS-клиент

Локальный Traefik 3.7.22 работал в Docker с отдельными монтированиями `/certs` и `/etc/traefik/dynamic_conf/conf.yml`, как в SPS, и включённым `file.watch`. Имя для выбора сертификата при установке соединения (SNI) — `mcp.example.com`. Клиент проверял цепочку до временного тестового центра сертификации, имя и срок действия. Для прошедших проверку соединений сравнивался SHA-256 конечного сертификата в формате DER с отпечатком нового сертификата в исходном каталоге.

| Условие                                                    | Результат                                                  |
| ---------------------------------------------------------- | ---------------------------------------------------------- |
| В исходном каталоге свежая пара, в Traefik просроченная    | Клиент отклонил сертификат по сроку действия               |
| Пустой поддомен, успешный скрипт, контейнер запущен заново | Клиент снова отклонил просроченный сертификат              |
| Старая копия ещё действительна для того же имени           | TLS 1.3 установлен, отпечаток отличается                   |
| При явном `mcp` скрипт обновил файлы, YAML остался прежним | Через 3,2 секунды клиент всё ещё получил прежний отпечаток |
| После запуска нового контейнера с обновлёнными файлами     | Цепочка, имя и срок прошли проверку, отпечаток совпал      |

Проверка воспроизводит чтение сертификатов и результат перезапуска на loopback. Она не измеряет время обновления Swarm и не проверяет публичную DNS-запись, выпуск Let's Encrypt или конкретную установку. Traefik [выбирает сертификат по SNI до обработки HTTP](https://doc.traefik.io/traefik/v3.7/reference/routing-configuration/http/tls/tls-certificates/#certificate-selection-sni). [Файловый провайдер](https://doc.traefik.io/traefik/v3.7/reference/install-configuration/providers/others/file/) отслеживает события файловой системы в каталоге конфигурации. Каталог сертификатов смонтирован отдельно.

### Маршруты и условия включения

`tools/deployer/up.sh:8–19` генерирует задание Certbot до запуска Traefik и прикладных сервисов. `tools/deployer/down.sh:8–18` снимает их в обратном порядке. В таблице приведены условия вызова для штатных скриптов. Прохождение предварительных проверок и успешный запуск стека зависят от окружения.

| Сервис         | Пустой поддомен     | Когда скрипт обрабатывает сервис                                                                            | Файлы в `tools/deployer/`                                                                               |
| -------------- | ------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Host           | `DOMAIN`            | Заданы имя сервиса и репозиторий образа Host                                                                | `host.sh:35–36,52–92`, `host/docker-compose.host.yaml.j2:24–29`                                         |
| API            | `DOMAIN`            | Задано имя, образ API или Host                                                                              | `api.sh:107–112,142–171,205–210`, `api/docker-compose.api.yaml.j2:30–35`                                |
| MCP            | `mcp.DOMAIN`        | Имя по умолчанию `mcp`. Образ берётся по порядку MCP → Host → API                                           | `mcp.sh:15–24,49–58,72–121`, `mcp/docker-compose.mcp.yaml.j2:22–27`                                     |
| Telegram       | `DOMAIN`            | Задано имя, образ Telegram, Host или API                                                                    | `telegram.sh:41–50,64–105`, `telegram/docker-compose.telegram.yaml.j2:22–27`                            |
| Portainer      | `DOMAIN`            | Скрипт вызывается напрямую, без проверки имени и репозитория                                                | `portainer.sh:13–44`, `portainer/docker-compose.portainer.yaml.j2:25–31`                                |
| Панель Traefik | Буквально `.DOMAIN` | Скрипт склеивает части через точку. DNS пропускает пустое имя записи. В задании Certbot получается `DOMAIN` | `traefik.sh:12–35`, `cloudflare/dns_records.yaml:44–55`, `traefik/docker-compose.traefik.yaml.j2:61–68` |

Каждый из шести шаблонов объявляет один TLS-маршрут с `Host(SERVICE_URL)`. Перенаправление HTTP и обработка проверки ACME работают на порту 80 (`traefik/docker-compose.traefik.yaml.j2:26–33,55–65`, `certbot/docker-compose.certbot.yaml.j2:14–20`). PostgreSQL, Redis и LLM не добавляют публичный TLS-маршрут.

Конфигурация очередного запуска, маршруты существующих сервисов Swarm и записи `tls.certificates` могут различаться. Пропущенный по условиям таблицы сервис пропускает также `down`. При смене имени очередной `up` сохраняет существующий YAML и добавляет новую пару. Два сервиса с одним доменом дают одну запись сертификата без учёта числа владельцев. Удаление по имени снимает эту запись целиком. Вызов `domain.sh present` сам по себе не создаёт маршрут Swarm.

### Выпуск, регистрация и применение

- `tools/deployer/domain.sh:15–43` управляет DNS в Cloudflare для обеих веток. При `USE_CLOUDFLARE_SSL=true` устанавливается сертификат Cloudflare Origin CA. Публичный клиент при проксировании видит [сертификат узла Cloudflare](https://developers.cloudflare.com/ssl/concepts/), а соединение с Traefik использует другой сертификат. Сравнение их отпечатков не отражает результат доставки (`tools/deployer/README.md:591–597`).
- В ветке Let’s Encrypt `tools/deployer/certbot/create_ssl_certificate.yaml:22–76` ждёт разрешения имени и ответа HTTP-01 с контрольным содержимым. Наличие `fullchain.pem` пропускает только `certbot certonly`. Копирование обеих частей в `/home/code/certs/` выполняется и при повторном применении.
- `tools/deployer/traefik/create_traefik.yaml:48–57,90–100` сохраняет существующий `/home/code/traefik.yml`. При первой установке `traefik.yml.j2:1–4` уже содержит пути панели Traefik, хотя `traefik.sh:21–32` вызывает `domain.sh` после запуска стека. У остальных сервисов регистрация предшествует запуску их стеков.
- `tools/deployer/traefik/yaml_editor.py:5–40` добавляет или удаляет точную пару `/certs/<домен>.crt` и `.key`. `add_service_cert_to_traefik.yaml:13–27` проверяет одну работающую реплику до принудительного обновления. `remove_service_cert_from_traefik.yaml:13–19` обновляет сервис до удаления DNS и файлов (`domain.sh:44–69`). Оба пути оставляют список cron без изменений.
- Порты 80 и 443 привязаны к узлу. При `stop-first` единственная реплика останавливается перед запуском следующей, поэтому принудительное обновление на одном сервере кратко прерывает HTTPS (`tools/deployer/traefik/docker-compose.traefik.yaml.j2:4–15,30–53`, `tools/deployer/README.md:1357–1359`).
- [Документация Certbot](https://eff-certbot.readthedocs.io/en/stable/using.html#renewing-certificates) указывает, что `renew` возвращает 0 и при отсутствии работы. `--deploy-hook` получает каталог `RENEWED_LINEAGE` и имена `RENEWED_DOMAINS` после успешного выпуска. Ошибка обработчика сама по себе не гарантирует ошибку команды `renew`. Уже выпущенная пара с устаревшей копией может не вызвать новый выпуск. Установщик SPS ставит Certbot через apt (`tools/deployer/certbot/install_certbot.yaml:6–11,29–33`), его версия на прежних установках неизвестна.

### Что меняется при обновлении проекта

`.github/workflows/release.yml:63–71` и `.github/workflows/mcp.yml:18–58` передают Portainer идентификатор образа через webhook. Отдельная задача публикации MCP настраивает DNS через `mcp_dns_aid.sh`. Ни один шаг не заменяет файл на сервере. Инфраструктурный workflow формирует `.env` отдельно для preview и production и запускает выбранный скрипт (`.github/workflows/ansible.yml:144,311,484,651,716–733`).

Новый шаблон начинает действовать на существующей установке после повторной генерации задания. Появление нового файла скрипта не меняет уже скопированную пару и загруженный сертификат. `certbot.sh:21–29` при пустом `CERTBOT_SERVICE_NAME` или включённом Cloudflare выходит до веток `up` и `down`. Само переключение режима не удаляет старый cron. Его удаляет `certbot/delete_certbot_renew_script.yaml:6–15`.

`tools/deployer/README.md:949–965,1117–1123,1250–1256` описывает первичный выпуск, отдельное применение конфигурации и пример обновления другого задания cron. Инструкции по восстановлению уже разошедшихся копий MCP и проверке внешнего отпечатка там нет.

### Вход через браузер и полномочия MCP

В текущем SPS `apps/mcp/http.ts:92–138` обрабатывает `GET /` и `HEAD /` до проверки транспорта. Они возвращают `302` на `/authentication/oauth`. В [M2commerce 0.0.52](https://github.com/flakecode/m2commerce/commit/64c0d2e143e88b7e20ff44153fa0ffe911687c20) использован `307`. Критерий #369 описывает переход на страницу подключения без требования конкретного кода. Сама страница показывает `window.location.origin + "/mcp"`, выполняет OAuth с PKCE S256 и проверяет `initialize` с последующим закрытием сессии (`apps/mcp/lib/oauth-authentication-page.ts:33–47,74–91,108–163,193–225`).

`tools/deployer/mcp/mcp.env.j2:4–13` включает авторизацию и задаёт публичный адрес с `/mcp`. Проверка Bearer, передача JWT субъекта в API и проверка прав находятся в разных компонентах (`apps/mcp/http.ts:184–205,269–323`, `apps/mcp/lib/oauth.ts:551–585,1026–1036,1344`, `apps/mcp/lib/auth-context.ts:20–72`, `libs/middlewares/src/lib/is-authorized/index.ts:106`).

#### Результаты локальных проверок

- Восемь HTTP-проверок с запущенным `apps/mcp/http.ts` прошли. `GET /` и `HEAD /` дали `302` с ожидаемым адресом. Страница входа и оба документа OAuth вернули `200`. Метаданные указали ресурс `/mcp` и метод `S256`. `POST /` и неизвестный путь вернули `404`. Анонимный `POST /mcp` дал `401` и заголовок `WWW-Authenticate`.
- Jest на Node 24.22.3 с `--experimental-vm-modules` прошёл 68 тестов в `apps/mcp/lib/{oauth,auth-context,server-card}.spec.ts`.
- Bun 1.4.4 прошёл все 6 сценариев `tools/dev/mcp-auth.test.ts` с изолированным Redis и локальной имитацией API авторизации. Есть вход с PKCE, `initialize`, проверка отозванной сессии и вызов `tools/list` через SDK с 22 инструментами (`:109–135,211–281,329–365,397–434`). Запросы к реальному API проекта с правами пользователя в эту проверку не входят.

## Code References

| Что нужно сопоставить                         | Источники                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Адрес сервиса и адрес в задании               | [MCP](https://github.com/singlepagestartup/singlepagestartup/blob/5fdfbd6141c98c4b2adc075f7f3e9a1d618546ee/tools/deployer/mcp.sh#L15), [Certbot](https://github.com/singlepagestartup/singlepagestartup/blob/5fdfbd6141c98c4b2adc075f7f3e9a1d618546ee/tools/deployer/certbot.sh#L14), [генератор](https://github.com/singlepagestartup/singlepagestartup/blob/5fdfbd6141c98c4b2adc075f7f3e9a1d618546ee/tools/deployer/certbot/generate_certbot_renew_script.yaml#L6)                                                                                 |
| Исходная пара, копия и загруженный сертификат | [Первичный выпуск](https://github.com/singlepagestartup/singlepagestartup/blob/5fdfbd6141c98c4b2adc075f7f3e9a1d618546ee/tools/deployer/certbot/create_ssl_certificate.yaml#L52), [скрипт](https://github.com/singlepagestartup/singlepagestartup/blob/5fdfbd6141c98c4b2adc075f7f3e9a1d618546ee/tools/deployer/certbot/certbot_renew_ssl_and_update_traefik.sh.j2#L5), [тома Traefik](https://github.com/singlepagestartup/singlepagestartup/blob/5fdfbd6141c98c4b2adc075f7f3e9a1d618546ee/tools/deployer/traefik/docker-compose.traefik.yaml.j2#L39) |
| Тесты существующих сценариев                  | [Локальный рендер Ansible](https://github.com/singlepagestartup/singlepagestartup/blob/5fdfbd6141c98c4b2adc075f7f3e9a1d618546ee/tools/deployer/github/configuration.test.mjs#L407), [проверки MCP](https://github.com/singlepagestartup/singlepagestartup/blob/5fdfbd6141c98c4b2adc075f7f3e9a1d618546ee/tools/dev/mcp-auth.test.ts#L397)                                                                                                                                                                                                             |

## Architecture Documentation

В SPS доменные имена, выдача сертификатов и настройка Swarm принадлежат `tools/deployer`. Сервисы передают конкретное имя через `domain.sh`. Certbot выпускает сертификаты. Ansible задаёт расписание и регистрирует пути к файлам в Traefik. Traefik принимает TLS-соединение. HTTP-код `apps/mcp` получает уже расшифрованный запрос. Ошибка TLS возникает до выбора пути `/` или `/mcp`. Правила размещения кода и проверок описаны в [контракте проекта](../../../../.agents/contracts/engineering/code-placement.md) и [соглашении о тестах](../../../../README.md#testing-convention-bdd-required).

## Historical Context (from thoughts/)

- [#199](../../processes/singlepagestartup/ISSUE-199.md#L1014) и [#215](../../processes/singlepagestartup/ISSUE-215.md#L208) описывают сбои HTTP-01 и DNS при первичном выпуске. Добавленный в `da6d2df79e` режим `set -e` останавливает команду при ошибке. Успешная повторная копия основного домена такую ошибку не вызывает.
- [Исходный инцидент](../../tickets/singlepagestartup/ISSUE-369.md#L31) относится к M2commerce 6 октября 2026 года. Внешний сертификат истёк 28 августа, более свежий в каталоге Certbot действовал с 27 сентября по 26 декабря. Исходная переменная окружения неизвестна. [Релиз 0.0.52](https://github.com/flakecode/m2commerce/releases/tag/0.0.52) описывает отдельную синхронизацию на сервере. Эти даты не характеризуют состояние проекта сегодня.
- В снимке SPS `322f9ae35f` из задачи обработчика корня не было. Его добавил [коммит 716c2a2def](https://github.com/singlepagestartup/singlepagestartup/commit/716c2a2defa1928f1106c6ed63665875106bf9a5). [PR #338](../../prs/338_description.md#L34) фиксирует проверку в браузере.

## Related Research

- [#215. Порядок запуска сервисов и проверки доступности](ISSUE-215.md#L159)
- [#316. Авторизация удалённого MCP](ISSUE-316.md)
- [#478. Публичные метаданные MCP](ISSUE-478.md#L50)
- [#504. DNS и настройки установки](ISSUE-504.md#L66)

## Open Questions

1. Какие действующие установки используют прямой HTTPS через Traefik и какие имена реально записаны в их серверных скриптах? Из текущего `.env` это восстановить нельзя.
2. Есть ли в зависимых проектах собственные маршруты, общие сертификаты на несколько доменов или имена каталогов Certbot, отличные от имени домена? Штатные шаблоны описывают по одному имени на маршрут.
3. Для какого развёрнутого сервиса будет проверена вся последовательность от внешнего HTTPS и OAuth до `initialize` и `tools/list`? В отчёте M2commerce есть вход и `initialize`, но нет результата `tools/list`. Локальный прогон SPS не подтверждает состояние развёрнутого сервиса.
