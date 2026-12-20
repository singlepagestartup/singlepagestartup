---
repository: singlepagestartup
issue_number: 484
status: Research Needed
created: 2026-12-12
---

# Issue: Настройки обхода для агентов и обнаружение сервисов через DNS

## Metadata

**URL**: https://github.com/singlepagestartup/singlepagestartup/issues/484
**Status**: Research Needed
**Created**: 2026-12-12
**Priority**: low
**Size**: medium
**Type**: research

## Problem to Solve

При проверке #478 сканер не нашёл предпочтения search, ai-input и ai-train и записи DNS-AID. Решения о допустимом использовании контента принимает владелец сайта.

## Key Details

- Описать действующие настройки robots.txt и варианты явного выбора для каждой установки. Сохранить Sitemap и правила для существующих роботов. Разделить техническую доступность и разрешения на использование контента.
- Проверить применимость DNS-AID и адресов каталогов на разных доменах. Описать ручную проверку и откат записей у провайдера DNS.

## Implementation Notes

Ничего не разрешать и не запрещать от имени дочерних проектов по умолчанию. Не обновлять DNS и политику работающего сайта в ходе исследования.

Отложенная задача по итогам #478. Тип research, приоритет low, размер medium.
