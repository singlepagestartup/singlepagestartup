---
date: 2026-12-15T03:37:43+03:00
researcher: flakecode
git_commit: 758b87987af9c531c090cc184b50f484eb32b610
branch: codex/issue-502-author-publications
repository: singlepagestartup
topic: "Подтверждение прав на сайт через DNS при деплое"
tags: [research, codebase, deployer, cloudflare, dns, webmaster]
status: complete
last_updated: 2026-12-15
last_updated_by: flakecode
---

# Research: Подтверждение прав на сайт через DNS при деплое

**Date**: 2026-12-15\
**Researcher**: flakecode\
**Git Commit**: 758b87987af9c531c090cc184b50f484eb32b610\
**Branch**: codex/issue-502-author-publications\
**Repository**: singlepagestartup

## Research Question

Какие параметры владелец сайта получает в Google Search Console, Bing Webmaster Tools и Яндекс Вебмастере? Какие записи должны появиться в Cloudflare и как деплоер передаёт переменные из настроек проекта в Ansible?

## Summary

Владелец входит в каждый кабинет, добавляет сайт, выбирает подтверждение через DNS и копирует данные из кабинета. Для сайта на `example.com` нужны две отдельные записи TXT на корне зоны и CNAME на имени с кодом Bing. После публикации владелец запускает проверку в каждом кабинете. Доступность записи через DNS и подтверждение прав в кабинете — разные результаты.

В текущем коде Host обслуживает `/robots.txt` и `/sitemap.xml`. Деплоер создаёт A-запись сайта, а для MCP есть отдельный сценарий публикации SVCB. В штатной конфигурации нет ключей подтверждения для трёх поисковых сервисов. Шесть имён ниже относятся к [описанию #504](https://github.com/singlepagestartup/singlepagestartup/issues/504).

## Detailed Findings

### Что скопировать из кабинетов

| Сервис и способ                                                                                                                             | Ключ имени и пример полного имени                      | Ключ значения и формат                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Google Search Console](https://support.google.com/webmasters/answer/9008080?hl=ru), доменный ресурс, ручное подтверждение TXT              | `GOOGLE_SEARCH_CONSOLE_TXT_NAME` → `example.com`       | `GOOGLE_SEARCH_CONSOLE_TXT_VALUE` → `google-site-verification=<код-Google>`                                                                          |
| [Bing Webmaster Tools](https://www.bing.com/webmasters/help/add-and-verify-site-12184f8b), Add your site manually → Add CNAME record to DNS | `BING_WEBMASTER_CNAME_NAME` → `<код-Bing>.example.com` | `BING_WEBMASTER_CNAME_TARGET` → [`verify.bing.com`](https://github.com/Domain-Connect/Templates/blob/master/bing.com.bingwebmasterdpoo.json#L12-L17) |
| [Яндекс Вебмастер](https://yandex.ru/support/webmaster/ru/service/rights), TXT-запись в DNS                                                 | `YANDEX_WEBMASTER_TXT_NAME` → `example.com`            | `YANDEX_WEBMASTER_TXT_VALUE` → [`yandex-verification: <код-Яндекса>`](https://yandex.ru/dev/webmaster/doc/ru/concepts/verification)                  |

В примере `@` в панели зоны означает `example.com`. Пользователь копирует всю строку TXT. Код Bing входит в имя, а адрес `verify.bing.com` — в поле цели. Владелец сохраняет существующие записи для других пользователей и сервисов.

Для сайта на `www.example.com` адреса проверок могут различаться. [Google](https://support.google.com/webmasters/answer/34592?hl=ru) включает `www` в доменный ресурс `example.com`, который охватывает все его поддомены. Отдельный доменный ресурс `shop.example.com` ограничен этим поддоменом и его дочерними именами. [Яндекс](https://yandex.ru/support/webmaster/ru/service/rights) различает адреса с `www` и без него. Для Bing полное имя берут из инструкции для выбранного сайта. Пример для корня зоны не определяет, где Bing разместит код для произвольного поддомена.

### Что видно в публичном DNS

[Cloudflare](https://developers.cloudflare.com/dns/proxy-status/use-cases/#domain-verification) публикует TXT без проксирования. Для проверочного CNAME нужен режим DNS only (`proxied: false`). Если в зоне включён [CNAME flattening для всех записей](https://developers.cloudflare.com/dns/cname-flattening/), DNS может вернуть адрес вместо CNAME. [Кавычки TXT](https://developers.cloudflare.com/dns/manage-dns-records/reference/dns-record-types/#txt) могут появляться при хранении записи в Cloudflare.

Пример проверки для корня зоны. Вторая команда принимает полное имя из кабинета Bing после подстановки своего кода.

```sh
dig +short TXT example.com
dig +short CNAME '<код-Bing>.example.com'
```

В первом ответе ожидаются обе строки TXT, при этом на одном имени могут существовать и другие TXT. Во втором ожидается `verify.bing.com.`. После появления записей владелец нажимает «Подтвердить» или Verify в соответствующем кабинете. Состояние карты сайта проверяется отдельно.

## Code References

- `tools/deployer/.env.example:20-32,91-96` содержит зону, реквизиты Cloudflare и поддомен Host. `tools/deployer/get_env.sh:3-25` читает всё после первого знака `=`.
- `tools/deployer/github_deployer.sh:198-205,243-271,371-414` разделяет секреты и обычные переменные. При пустых значениях скрипт удаляет только явно перечисленные настройки.
- `.github/workflows/ansible.yml:44-58,382-396,423,550-562,589,712-729` задаёт отдельные настройки для preview и production. Шаг для production формирует `.env` из массива `settings`.
- `tools/deployer/up.sh:16-19` запускает Host в конце деплоя. `tools/deployer/host.sh:52-59,73-86` собирает `SERVICE_URL` и вызывает `domain.sh` до запуска Host.
- `tools/deployer/domain.sh:9-34` вызывает Cloudflare до выбора способа выдачи сертификата. `USE_CLOUDFLARE_SSL` сам по себе не определяет DNS-провайдера. `tools/deployer/cloudflare/dns_records.yaml:44-59` работает с типом A и включает `solo: true` для этой записи.
- `tools/deployer/mcp.sh:95-105`, `tools/deployer/ansible_vars.sh:3-18` и `tools/deployer/cloudflare/mcp_dns_aid.yaml:6-49,77-90` показывают передачу переменных по имени, проверку активной зоны и различение ручных и управляемых записей.
- `apps/host/app/robots.txt/route.ts:14-25` указывает адрес карты. `apps/host/app/sitemap.xml/route.ts:16-34,59-88` формирует карту или индекс карт и возвращает 503 при временной ошибке.

## Architecture Documentation

Локальные скрипты читают `tools/deployer/.env`. В GitHub Actions значения проходят через `github_deployer.sh`, настройки репозитория и `ansible.yml`, который восстанавливает файл на исполнителе. Для передачи значения в плейбук функция `ansible_with_vars` экспортирует переменную в окружение Ansible и передаёт её имя.

На тестовых значениях YAML из задачи разобран пакетом `yaml`. Все шесть ключей совпали с именами в примере `.env`. Функция `get_env` вернула строки без изменений, включая `=` в значении Google и пробел после двоеточия у Яндекса. Проверка охватывала примеры конфигурации. Деплой не запускался, реальные кабинеты и зона DNS не менялись.

## Historical Context (from thoughts/)

В [проверке #380](https://github.com/singlepagestartup/singlepagestartup/blob/b2330c3c3ead401ff6edec0d31093712d3dcf5bd/thoughts/shared/research/singlepage/ISSUE-380-production-review.md) отдельно рассмотрены доступность карты и фактическая индексация страниц. В [исследовании #478](https://github.com/singlepagestartup/singlepagestartup/blob/b2330c3c3ead401ff6edec0d31093712d3dcf5bd/thoughts/shared/research/singlepage/ISSUE-478.md) описана повторная публикация SVCB для MCP без дубликатов.

## Related Research

- [#380. Метаданные и индексация страниц Host](https://github.com/singlepagestartup/singlepagestartup/blob/b2330c3c3ead401ff6edec0d31093712d3dcf5bd/thoughts/shared/research/singlepage/ISSUE-380.md)
- [#478. Публикация DNS-AID в Cloudflare](https://github.com/singlepagestartup/singlepagestartup/blob/b2330c3c3ead401ff6edec0d31093712d3dcf5bd/thoughts/shared/research/singlepage/ISSUE-478.md)

## Open Questions

Для конкретного проекта остаётся сверить полное имя CNAME из Bing, если сайт работает на поддомене. Коды всех трёх сервисов доступны владельцу после добавления сайта в соответствующие кабинеты.
