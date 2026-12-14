---
issue_number: 502
issue_title: "Публикации и платный доступ из кабинета автора в профиле"
repository: singlepagestartup
created_at: 2026-12-14T14:41:45Z
last_updated: 2026-12-14T15:30:31Z
status: complete
current_phase: complete
---

# Process Log: Публикации и платный доступ из кабинета автора в профиле

## Purpose

Ведение публикаций и подписок из профиля.

## Phase Status

- Create: completed
- Research: completed
- Plan: completed
- Implement: completed
- Current phase: complete
- Next step: code review / merge

## Phase Notes

### Create

- Summary: Автор работает из своего кабинета. Страницы редактируются в админке.
- Outputs: https://github.com/singlepagestartup/singlepagestartup/issues/502

### Research

- Проверены права, два пути создания оффера, подключение виджетов и сценарии оплаты. Результат записан в thoughts/shared/research/singlepagestartup/ISSUE-502.md.

### Plan

- Принят план по этапам владения, сборки и проверки из thoughts/shared/plans/singlepagestartup/ISSUE-502.md. Проверку этапов пользователь делегировал руководителю задачи.

### Implement

- Автор создаёт статьи, закрытые блоки и вложения из профиля. Пять страниц Host и 35 связанных записей выгружены через штатный dump. Сервер ограничивает выдачу по владельцу и роли продукта.
- Проверены регистрация, обе покупки, независимость прав, повтор запроса, смена продукта и отзыв доступа. Период подписки виден до оплаты.
- [PR #503](https://github.com/singlepagestartup/singlepagestartup/pull/503) продолжает #490. [Журнал приёмки](../../handoffs/singlepagestartup/ISSUE-502-progress.md) содержит результаты проверок и исходные ошибки.

## Incident Log

<!-- incident-count: 4 -->

### Incident 1 — Расчёт цены цифрового товара

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Проверка checkout отклонила цену без price_formula.
- **Root Cause**: Быстрый расчёт цены без формулы применим к физическим товарам.
- **Fix**: При создании предложения сохраняется штатная формула умножения цены на количество.
- **Preventive Action**: Проверять предложение через расчёт заказа и зачисление роли.
- **References**: ecommerce/publication-products.integration.spec.ts

### Incident 2 — Защита выгрузки Website Builder

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Выгрузка остановилась до записи снимков.
- **Root Cause**: Отдельная сборка не подключила политику видимости Blog.
- **Fix**: Вызван штатный configurePrivateWidgetGuard перед экспортом.
- **Preventive Action**: Использовать сборку с зарегистрированным Blog и выгружать только выбранные записи.
- **References**: website-builder/models/widget/backend/app/api/src/lib/repository.ts

### Incident 3 — Регистрация по электронной почте

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: После создания учётной записи сервер отвечал 422.
- **Root Cause**: При повторной передаче через HTTP даты превратились в строки до проверки выходной схемы Identity.
- **Fix**: Регистрацию выполняет собственный сервис Identity. Из ответа исключены хеш, соль и код сброса пароля.
- **Preventive Action**: Проверять создание профиля через публичный API и отсутствие платных ролей у нового пользователя.
- **References**: apps/api/specs/scenario/singlepagestartup/issue-502/backend-publications.scenario.spec.ts

### Incident 4 — Срок подписки перед покупкой

- **Phase**: Implement
- **Occurrences**: 1
- **Symptom**: Форма заказа показывала цену за штуку, у характеристики «Интервал» не было значения.
- **Root Cause**: Расчёт не возвращал период, а характеристика искала системное значение в локализованном поле.
- **Fix**: Расчёт возвращает период, а карточка товара, форма и кошелёк используют общий перевод.
- **Preventive Action**: Сверять срок и цену на странице покупателя и в расчёте перед оплатой.
- **References**: libs/modules/ecommerce/relations/stores-to-products/backend/app/api/src/lib/service/singlepage/quote/index.ts

## Reusable Learnings

- Проверять весь путь через HTTP с включённым кешем. Прямой вызов сервиса не обнаруживает повторную сериализацию дат.
- Проверять срок подписки в интерфейсе покупателя на языке сайта, при расчёте цены и в подтверждении списания.
