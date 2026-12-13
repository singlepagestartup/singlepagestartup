---
issue_number: 485
issue_title: "Сократить оставшиеся зависимости публичных страниц SPS"
repository: singlepagestartup
created_at: 2026-12-12T00:34:34Z
last_updated: 2026-12-12T00:34:34Z
status: active
current_phase: create
---

# Process Log: ISSUE-485 - Сократить оставшиеся зависимости публичных страниц SPS

## Purpose

После разделения Dashboard и редактора в #478 нужно проверить, почему код разбора TipTap и части административных вариантов всё ещё входят в общие файлы. У Website Builder Feature copy-request есть прямые импорты @tiptap/core, @tiptap/html и StarterKit.

## Phase Status

- Create: completed
- Research: not_started
- Plan: not_started
- Implement: not_started
- Current phase: create
- Next step: core/10-research при возвращении к задаче.

## Phase Notes

### Create

- Summary: Выделено из #478 по решению владельца.
- Outputs: `thoughts/shared/tickets/singlepagestartup/ISSUE-485.md`, [GitHub #485](https://github.com/singlepagestartup/singlepagestartup/issues/485).
- Notes: В текущую реализацию #478 не входит.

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

—
