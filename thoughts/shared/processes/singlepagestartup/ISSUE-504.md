---
issue_number: 504
issue_title: "При деплое создавать в Cloudflare DNS-записи для Google Search Console, Bing Webmaster Tools и Яндекс Вебмастера"
repository: singlepagestartup
created_at: 2026-12-14T23:30:34Z
last_updated: 2026-12-18T13:48:01Z
status: active
current_phase: complete
---

# Process Log: ISSUE-504 - При деплое создавать в Cloudflare DNS-записи для Google Search Console, Bing Webmaster Tools и Яндекс Вебмастера

## Purpose

Журнал настройки DNS для подтверждения прав на сайт в Google, Bing и Яндексе.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: completed
- Current phase: complete
- Next step: code review / merge

## Phase Notes

### Create

- Summary: В задаче описаны подтверждение прав через DNS, отправка карты сайта и повторная проверка после задержки DNS.
- Outputs: thoughts/shared/tickets/singlepagestartup/ISSUE-504.md, https://github.com/singlepagestartup/singlepagestartup/issues/504
- Notes: Статус в GitHub Project — Research Needed. Первая версия ограничена Cloudflare. Проектирование и реализация остаются на следующих этапах.

### Research

- Summary: Владелец добавляет сайт в кабинеты и подтверждает права. Для деплоя описаны два TXT, один CNAME и шесть переменных с именами и значениями записей.
- Outputs: thoughts/shared/research/singlepagestartup/ISSUE-504.md, https://github.com/singlepagestartup/singlepagestartup/issues/504#issuecomment-7718927586
- Notes: В GitHub Project установлен статус Research in Review. Примеры YAML и `.env` проверены на тестовых значениях. Параметры конкретного сайта выдаёт каждый сервис.

### Plan

- Summary: Три этапа охватывают передачу шести параметров, публикацию DNS и проверку записей и карты сайта.
- Outputs: thoughts/shared/plans/singlepagestartup/ISSUE-504.md, https://github.com/singlepagestartup/singlepagestartup/issues/504#issuecomment-7841975934
- Notes: Владелец согласовал этапы и переход к реализации в текущей ветке вместе с #299. Вызов Ansible на управляющем узле учитывает обновления деплоера после исследования.

### Implement

- Summary: После успешного запуска Host деплоер добавляет в Cloudflare недостающие записи, сверяет публичный DNS, ссылку в robots.txt и XML карты. Для каждого сервиса выводится результат.
- Outputs: thoughts/shared/handoffs/singlepagestartup/ISSUE-504-progress.md, `tools/deployer/README.md`, https://github.com/singlepagestartup/singlepagestartup/pull/544
- Notes: Прошли 14 тестов настроек и 6 сценариев деплоя с локальными ответами Cloudflare, DNS и сайта. Проверка в рабочей зоне и подтверждение прав в кабинетах остаются за владельцем.

## Incident Log

<!-- incident-count: 2 -->

### Incident 1 — Недоступные модели исследовательских ролей

- **Phase**: Research
- **Occurrences**: 2
- **Symptom**: Сессии `codebase-analyzer` и `web-search-researcher` завершились до начала поиска.
- **Root Cause**: Текущая учётная запись не поддерживает заданные в ролях модели `gpt-5.4` и `gpt-5.4-mini`.
- **Fix**: Обе проверки выполнили агенты с доступной моделью по тем же инструкциям ролей.
- **Preventive Action**: При таком отказе использовать доступную модель с инструкциями соответствующей роли.
- **References**: `.codex/agents/codebase-analyzer.toml`, `.codex/agents/web-search-researcher.toml`.

### Incident 2 — Публичный DNS может сохранить неполный набор TXT

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: При проверке кода обнаружили, что ответ DNS после публикации Google мог попасть в кеш до добавления записи Яндекса.
- **Root Cause**: Публикация и проверка чередовались для сервисов с одним именем TXT.
- **Fix**: Сначала опубликовать записи всех сервисов, затем запросить каждую пару имени и типа один раз.
- **Preventive Action**: При первом деплое проверить видимость обоих TXT в общем ответе и число запросов к резолверу.
- **References**: `tools/deployer/cloudflare/webmaster_dns.py`, `tools/deployer/cloudflare/webmaster_dns.test.mjs`.

## Reusable Learnings

- Для новых настроек деплоя проверять имена в `github_deployer.sh` и обоих местах шага GitHub Actions — в `env` и в массиве `settings`.
