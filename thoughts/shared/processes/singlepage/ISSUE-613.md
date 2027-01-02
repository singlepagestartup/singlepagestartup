---
issue_number: 613
issue_title: "RBAC. Разделить изменения каталога по ресурсам, HTTP-методам и разрешениям Subject"
repository: singlepagestartup
created_at: 2026-12-27T19:16:01Z
last_updated: 2026-12-30T19:47:33Z
status: active
current_phase: complete
---

# Process Log: ISSUE-613 — RBAC. Разделить изменения каталога по ресурсам, HTTP-методам и разрешениям Subject

## Purpose

RBAC. Разделить изменения каталога по ресурсам, HTTP-методам и разрешениям Subject

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: completed
- Current phase: complete
- Next step: code review / merge

## Phase Notes

### Create

- Summary: Для каждого действия нужны самостоятельные права, проверки связей и возможность переопределить одну операцию в Startup.
- Outputs: [Локальная задача](../../tickets/singlepage/ISSUE-613.md), [GitHub #613](https://github.com/singlepagestartup/singlepagestartup/issues/613). Triage → Research Needed.
- Notes: По итогам разбора #609. Приоритет high и размер large — предварительная оценка по очерёдности и объёму переноса.

### Research

- Summary: В #609 уже разделили операции продавца. Проверил 49 разрешений и потребителей. Нашёл ошибку в передаче дат и расхождение в условии о двух магазинах.
- Outputs: [Исследование и таблица](../../research/singlepage/ISSUE-613.md), [комментарий в #613](https://github.com/singlepagestartup/singlepagestartup/issues/613#issuecomment-8218352189). Статус Research in Review подтверждён.
- Notes: Прошли 10 сценариев #609, браузерные проверки цен и назначения владельца. Сбой штатного сценария товара описан ниже. Перенос прав и откат ещё не проверены.

### Plan

- Summary: Автор подтвердил цель и поручил пройти все этапы после сопоставления с транзакциями и публикациями. Сохраняем 409 для второго магазина. Для записи атрибутов разделяем полномочия по владельцу, как для разных действий с транзакциями.
- Outputs: [План](../../plans/singlepage/ISSUE-613.md), [комментарий](https://github.com/singlepagestartup/singlepagestartup/issues/613#issuecomment-8223599514). Статус Plan in Review проверен.
- Notes: В #612 связь владельца блокируется до повторной проверки полномочий. Общая блокировка каталога сама по себе не мешает административному отзыву связи.

### Implement

- Summary: Разделены операции с атрибутами магазина, товара и предложения. У остальных 28 действий права на конкретную запись проверяет сервис соответствующего ресурса. Проверка повторяется под блокировкой. Обновлены редактор, SDK, MCP, OpenAPI и поставка разрешений.
- Outputs: [Ход работы](../../handoffs/singlepage/ISSUE-613-progress.md), [проверки](../../../../apps/api/specs/scenario/singlepagestartup/issue-613). На этапе In Dev проверены сценарии #613, #609, #612 и #414, права на чистой установке и обновлении, откат и три сценария Chromium.
- Notes: Проверен итоговый diff ветки. [PR #637](https://github.com/singlepagestartup/singlepagestartup/pull/637) открыт для проверки человеком. [Комментарий в задаче](https://github.com/singlepagestartup/singlepagestartup/issues/613#issuecomment-8224567161) опубликован, статус Code Review подтверждён повторным чтением. В исходном наборе прав отсутствовали связи ролей со старыми POST. Порядок переноса собственных ограничений проекта описан в [README](../../../../libs/modules/rbac/models/subject/README.md#upgrade-seller-catalogue-permissions).

## Incident Log

<!-- incident-count: 6 -->

### Incident 1 — Условие о двух магазинах расходится с текущей схемой

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: В #613 требуется общий товар в двух магазинах, в #609 проверяется отказ 409.
- **Root Cause**: Задача описывает ревизию `a14326272c`. Коммит `7e871b1c97` ограничил все SKU товара одним магазином.
- **Fix**: Проверил схему, данные и оба способа добавления SKU. После уточнения цели сохранил действующее ограничение. Для второго магазина обе попытки завершаются 409.
- **Preventive Action**: При переносе прав сверять условия задачи с ограничениями PostgreSQL и правилами ревью.
- **References**: [#614](https://github.com/singlepagestartup/singlepagestartup/pull/614), [правила каталога](../../../../libs/modules/ecommerce/relations/stores-to-products/README.md#product-management).

### Incident 2 — PATCH атрибута отклоняет дату из SDK

- **Phase**: Research
- **Occurrences**: 1
- **Symptom**: Для `date` и `datetime` сервер возвращает 422 даже при корректном значении `Date` в SDK.
- **Root Cause**: JSON передаёт строку ISO. В новом обработчике схема ожидает объект `Date`, а прежнее преобразование больше не выполняется.
- **Fix**: Схема PATCH принимает даты в ISO и явный null. Проверено сохранение даты, очистка и отказ 422 для 31 февраля без изменения данных.
- **Preventive Action**: Проверять обновление и очистку дат через SDK с сериализацией, включая отказ для ошибочной строки.
- **References**: [Контракт атрибута](../../../../libs/modules/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog.ts#L568), [результаты проверки](../../research/singlepage/ISSUE-613.md#транспорт-и-типы).

### Incident 3 — После создания товара фильтр недоступен

- **Phase**: Research
- **Occurrences**: 2
- **Symptom**: В штатном `admin.product-lifecycle` первая вкладка показывает 22 строки вместо одной. Во второй вкладке виден новый товар.
- **Root Cause**: После успешного POST подтверждение «Закрыть форму без сохранения?» перекрывает таблицу. Проверка скрытия редактора по роли проходит при открытом подтверждении. Поле поиска не принимает ввод.
- **Fix**: Тест ждёт, пока форма закончит сохранять товар и публичное разрешение. В штатном прогоне Chromium форма закрылась без подтверждения, поиск, правка, удаление и восстановление прошли.
- **Preventive Action**: При сбое ввода после сохранения проверить открытые диалоги и доступность поля до поиска ошибок в фильтре или кеше.
- **References**: [Сценарий](../../../../tools/testing/administration/products.mjs#L103-L134), [закрытие формы](../../../../tools/testing/administration/relations-steps.mjs#L108-L111).

### Incident 4 — Проверка отзыва прав не меняла связь

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: В первом прогоне сценария отзыва PATCH вернул 200.
- **Root Cause**: Тест перехватывал репозиторий Subject. Блокировку запрашивал другой экземпляр, переданный в сервис каталога.
- **Fix**: Отозвал связь через её сервис перед входом в фактическую блокировку. Ответ 403, назначение неактивно, SKU сохранился.
- **Preventive Action**: При проверке отзыва читать после запроса и запись, и назначение.
- **References**: [Проверка каталога](../../../../apps/api/specs/scenario/singlepagestartup/issue-613/catalogue/scenario.spec.ts).

### Incident 5 — Типы MCP в тестах отличались от приложения

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: При проверке тестов TypeScript не распознавал параметр `next` при вызове SDK. После подключения типов Next.js компилятор не мог вывести переносимые объявления регистраций MCP.
- **Root Cause**: Конфигурация тестов наследовала CommonJS и не включала глобальные типы Next.js. Сам MCP использует модули ES.
- **Fix**: Включил режим ESNext и глобальные объявления Next.js. Явно проверил ответ инструмента через `CallToolResultSchema`. Оба проекта TypeScript и 176 тестов MCP прошли.
- **Preventive Action**: При изменении теста MCP проверять обе конфигурации.
- **References**: [Конфигурация тестов](../../../../apps/mcp/tsconfig.spec.json).

### Incident 6 — Гость видит цену, но не может найти характеристики предложения

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Гостю доступна карточка товара. Чтение отдельной связи по ID возвращает 200, а поиск по ID предложения возвращает 403.
- **Root Cause**: Карточка получает цену через `quote`. Этот вызов обходится без списка связей предложения с атрибутами. В базе и снимках отсутствовало разрешение GET для списка.
- **Fix**: Создал через SDK публичное разрешение на GET коллекции и выгрузил его через dump. На временных таблицах проверил повторный seed и сохранение более строгой настройки роли.
- **Preventive Action**: При проверке витрины читать публичные связи и значения через SDK без сессии. После ограничения по роли повторять запросы от гостя и назначенного читателя. Проверять отказ при записи и сохранность значения.
- **References**: [Права на чтение](../../../../libs/modules/ecommerce/relations/stores-to-products-to-attributes/README.md#reading-an-offers-attributes), [сценарий Chromium](../../../../tools/testing/store-service/product-access.browser.spec.mjs).

## Reusable Learnings

- Сценарий, который сам выдаёт отсутствующие права, не доказывает полноту поставки. Сравнивать снимки и установленные разрешения до создания тестовых записей.
