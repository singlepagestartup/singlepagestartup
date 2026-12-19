---
issue_number: 504
issue_title: "При деплое создавать в Cloudflare DNS-записи для Google Search Console, Bing Webmaster Tools и Яндекс Вебмастера"
start_date: 2026-12-18T13:37:05Z
plan_file: thoughts/shared/plans/singlepagestartup/ISSUE-504.md
status: complete
completed_date: 2026-12-18
---

# Implementation Progress: ISSUE-504 - При деплое создавать в Cloudflare DNS-записи для Google Search Console, Bing Webmaster Tools и Яндекс Вебмастера

**Started**: 2026-12-18
**Plan**: `thoughts/shared/plans/singlepagestartup/ISSUE-504.md`

## Phase Progress

### Phase 1: Production settings

- [x] Started: 2026-12-18T13:37:05Z
- [x] Completed: 2026-12-18T13:38:16Z
- [x] Automated verification: PASSED. 14 тестов синхронизации и передачи настроек GitHub Actions.

### Phase 2: Cloudflare DNS

- [x] Started: 2026-12-18T13:38:18Z
- [x] Completed: 2026-12-18T13:39:25Z
- [x] Automated verification: PASSED. Проверка синтаксиса Bash и Ansible, запуск через Host, повтор, конфликты и отказы API.

### Phase 3: Public checks and instructions

- [x] Started: 2026-12-18T13:39:27Z
- [x] Completed: 2026-12-18T13:48:01Z
- [x] Automated verification: PASSED. Шесть сценариев деплоя с локальным DNS и HTTP, включая задержку DNS, ошибку карты и разные имена зоны и сайта.

## Incident Log

<!-- incident-count: 1 -->

### Incident 1 — Публичный DNS может сохранить неполный набор TXT

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: При проверке кода обнаружили, что ответ DNS после публикации Google мог попасть в кеш до добавления записи Яндекса.
- **Root Cause**: Публикация и проверка чередовались для сервисов с одним именем TXT.
- **Fix**: Сначала опубликовать записи всех сервисов, затем запросить каждую пару имени и типа один раз.
- **Preventive Action**: При первом деплое проверить видимость обоих TXT в общем ответе и число запросов к резолверу.
- **References**: `tools/deployer/cloudflare/webmaster_dns.py`, `tools/deployer/cloudflare/webmaster_dns.test.mjs`.

## Summary

### Changes Made

- В production доступны шесть необязательных переменных. После старта Host плейбук публикует TXT Google и Яндекса и CNAME Bing. Отчёт показывает, какие записи принял Cloudflare и какие уже видны в публичном DNS.
- При ревью проверили передачу значений от файла настроек до Cloudflare, сохранность чужих записей, пропуск preview и проверки сайта. Для общей ветки с #299 повторно прошли 88 тестов SDK.
- Вручную остаётся проверить production и preview в Actions, сверить зону до и после повтора, открыть robots.txt и карту сайта, завершить проверку в кабинетах. Рабочие настройки и DNS во время тестов не меняли.

### Pull Request

- [x] PR created: [PR #544](https://github.com/singlepagestartup/singlepagestartup/pull/544)
- [x] PR number: 544

### Final Status

- [x] All phases completed
- [x] All automated checks in the #504 plan passed
- [ ] Issue marked as Done

**Last updated**: 2026-12-18T13:48:01Z
