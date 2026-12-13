---
repository: singlepagestartup
issue_number: 483
status: Research Needed
created: 2026-12-12
---

# Issue: Каталог публичных API, ссылки на документацию и навыки агентов

## Metadata

**URL**: https://github.com/singlepagestartup/singlepagestartup/issues/483
**Status**: Research Needed
**Created**: 2026-12-12
**Priority**: low
**Size**: medium
**Type**: research

## Problem to Solve

В #478 обнаружение MCP вынесено в отдельную настройку. Для API Catalog и каталога навыков нужны реальные публичные источники. Анонимный запрос openapi.json при исследовании вернул 403.

## Key Details

- Проверить доступные описания сервисов и публичные навыки. Для действительно опубликованных ресурсов определить состав /.well-known/api-catalog, /.well-known/agent-skills/index.json и ссылок Link по RFC 9727 и правилам клиентов.
- Проверить существование каждого документа, тип содержимого и отсутствие языкового перенаправления. Установка без публичного API или навыков должна работать без этих документов.

## Implementation Notes

Не раскрывать внутренние операции, секреты и закрытые спецификации. Проверить установку с отдельным доменом API и лендинг без сервисов.

Отложенная задача по итогам #478. Тип research, приоритет low, размер medium.
