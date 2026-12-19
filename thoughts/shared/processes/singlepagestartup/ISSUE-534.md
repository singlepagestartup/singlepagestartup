---
issue_number: 534
issue_title: "RBAC: удалить removeLegacyAuthenticationStorage после обновления всех проектов"
repository: singlepagestartup
created_at: 2026-12-18T10:10:28Z
last_updated: 2026-12-18T10:11:15Z
status: active
current_phase: create
---

# Process Log: ISSUE-534 - RBAC: удалить removeLegacyAuthenticationStorage после обновления всех проектов

## Purpose

Отследить обновление зависимых проектов и удаление временной очистки браузерных хранилищ из клиентского SDK Subject.

## Phase Status

- Create: completed
- Research: not_started
- Plan: not_started
- Implement: not_started
- Current phase: create
- Next step: `core/10-research 534`. Проверить версии установок и сроки действия старых токенов до удаления кода.

## Phase Notes

### Create

- Summary: После [PR #533](https://github.com/singlepagestartup/singlepagestartup/pull/533) клиент удаляет старые refresh-токены из браузерных хранилищ. Удаление временного кода зависит от выпуска обновлений во всех проектах.
- Outputs: [Локальная задача](../../tickets/singlepagestartup/ISSUE-534.md), [GitHub #534](https://github.com/singlepagestartup/singlepagestartup/issues/534). Статус в проекте — `Research Needed`.
- Notes: На момент создания сведения об обновлении каждой установки ещё предстоит собрать. Штатные продление и выход сохраняются.

### Research

- Summary: —
- Outputs: —
- Notes: —

### Plan

- Summary: —
- Outputs: —
- Notes: —

### Implement

- Summary: —
- Outputs: —
- Notes: —

## Incident Log

<!-- incident-count: 0 -->

## Reusable Learnings

- При удалении временного кода учитывать срок действия ранее выданных токенов и дату обновления последней установки.
