---
repository: singlepagestartup
issue_number: 478
status: In Dev
created: 2026-12-12
---

# Issue: Готовность SPS к работе с агентами и скорость загрузки дочерних сайтов

## Metadata

**URL**: https://github.com/singlepagestartup/singlepagestartup/issues/478
**Status**: In Dev
**Created**: 2026-12-12
**Priority**: high
**Size**: large
**Type**: research

## Problem to Solve

После предыдущих улучшений [Is It Agent Ready](https://isitagentready.com/singlepagestartup.com) даёт 17/100. В [мобильном PageSpeed](https://pagespeed.web.dev/analysis/https-singlepagestartup-com/1sd8p672djjjhm15u2i4ms?form_factor=mobile) производительность составляет 59/100, [на компьютере](https://pagespeed.web.dev/analysis/https-singlepagestartup-com/1sd8p672djjjhm15u2i4ms?form_factor=desktop) — 47/100. Оба сервиса после перехода с корня проверяют /ru. Нужно сопоставить результаты с опубликованными ответами и исходным кодом SPS.

## Key Details

- Отделить сетевые ошибки карты сайта от отсутствующих возможностей. Проверить выдачу Markdown, заголовки, правила обхода, каталоги и доступность MCP на нужном домене.
- Найти элемент LCP, проверить размеры и приоритет изображений, кеширование, загрузку JavaScript и доступность основной области страницы.
- Сопоставить результаты с прежними проверками и определить, что смогут унаследовать дочерние проекты.

## Implementation Notes

После исследования владелец выбрал отложенную загрузку административной панели и редактора, объединение одновременных запросов sitemap и обнаружение MCP по настройке установки. Подготовку изображений оставил на усмотрение контент-редакторов. Итоги проверок сохраняются в [плане](../../plans/singlepagestartup/ISSUE-478.md).

## Отложенные задачи

- [#479](https://github.com/singlepagestartup/singlepagestartup/issues/479) закрыта. Владелец вернул в #478 сжатие изображений главной SPS, выбор приоритета иллюстрации и проверку LCP. Цель для PageSpeed Insights — от 90 баллов на телефоне и компьютере.
- [#480 — Проверить Markdown для публичных страниц с вложенными виджетами](https://github.com/singlepagestartup/singlepagestartup/issues/480)
- [#481 — Согласовать основную область страницы между Layout и виджетами](https://github.com/singlepagestartup/singlepagestartup/issues/481)
- [#482 — Оценить WebMCP на публичных сценариях SPS](https://github.com/singlepagestartup/singlepagestartup/issues/482)
- [#483 — Каталог публичных API и навыки агентов](https://github.com/singlepagestartup/singlepagestartup/issues/483). В #478 входит только описание уже опубликованного MCP и ссылка на каталог в заголовке Link.
- [#484 — Настройки обхода для агентов и обнаружение сервисов через DNS](https://github.com/singlepagestartup/singlepagestartup/issues/484)
- [#485 — Сократить оставшиеся зависимости публичных страниц SPS](https://github.com/singlepagestartup/singlepagestartup/issues/485)
