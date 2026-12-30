---
issue_number: 612
issue_title: "RBAC. Разделить действия CRM по маршрутам и разрешениям Subject"
start_date: 2026-12-30T08:14:15Z
plan_file: thoughts/shared/plans/singlepage/ISSUE-612.md
status: complete
completed_date: 2026-12-30
---

# Implementation Progress: ISSUE-612

**Started** 2026-12-30 · [План](../../plans/singlepage/ISSUE-612.md)

## Phase Progress

### Phase 1. Полномочия в момент записи

- [x] Started: 2026-12-30T08:14:15Z
- [x] Completed: 2026-12-30T08:19:36Z
- [x] Automated verification: Два воспроизведения вернули 200 до правки и 403 после неё. Повторное чтение подтвердило исходные значения.

### Phase 2. Независимые действия и вторая сессия

- [x] Started: 2026-12-30T08:19:36Z
- [x] Completed: 2026-12-30T08:27:07Z
- [x] Automated verification: Пять сценариев #612, десять сценариев #609, 31 тест RBAC и проверка двух сессий Chromium прошли.

### Phase 3. Установка и передача на ревью

- [x] Started: 2026-12-30T08:27:07Z
- [x] Completed: 2026-12-30T08:34:55Z
- [x] Automated verification: Сборка API, TypeScript, тесты, проверки проекта, ревью индекса и ветки прошли.

[Журнал работы и инциденты](../../processes/singlepage/ISSUE-612.md)

## Summary

### Changes Made

Проверка полномочий при назначении кошелька и во всех шести операциях записи воронки. Сохранены 17 адресов, состав ролей и схема БД. [README Subject](../../../../libs/modules/rbac/models/subject/README.md#store-crm-permissions-and-rollback) описывает обновление дочерних проектов.

### Verification

- `npm run test:scenario:issue -- singlepagestartup 612` — 5 сценариев. Роли двух владельцев дают разные права. При запрете обработчик не вызывается. Проверены чужой магазин, чужая задача, отзыв связей, повтор, старый POST, подмена `kind` и переопределение Startup.
- В тестах отзыва связь менялась в транзакции непосредственно перед получением блокировки. Обе исходные ошибки воспроизведены до исправления. При отвязке сотрудника API возвращает 404 и не создаёт счёт.
- `npm run test:scenario:issue -- singlepagestartup 609` — 10 сценариев. В пяти наборах Jest для сотрудников, учёта работы, оплаты и двух SDK прошёл 31 тест.
- В разовом тесте Chromium на Host два владельца открыли карточку одного сотрудника. После PATCH оба увидели один и тот же счёт без перезагрузки. Отзыв связи первого владельца привёл к 403 и скрыл данные только у него. Восстановление вернуло доступ. При отправке формы найма после отзыва доступа POST вернул 403. В карточке появилось сообщение об отсутствии доступа, навигация осталась доступной. Временные записи удалены.
- Штатный dump Permission и связей с ролями совпал с 17 активными снимками и архивом POST. В разовой проверке `dump` и `applyRecords` использовали временные копии 213 таблиц. Двойная установка и двойное обновление с явно заданными ролями сохранили более строгое ограничение выплаты. Откат транзакции и загрузка исходной выгрузки в пустые таблицы восстановили прежние права и связи.
- На подключённой базе сверены все 17 методов и путей в Hono, идентификаторы разрешений, функции построения URL и экспорты обоих SDK. Старый путь не разрешается.
- Прошли `npm run lint`, `npm run check:framework-startup`, `npm run check:sdk-imports`, `npm run check:sdk-reads` и `node tools/dev/audit-consistency-reads.mjs`. Шесть замечаний по чтениям SDK проверены по `origin/main`. Они вне изменённых путей.
- `tsc --noEmit` для `apps/api/tsconfig.json` и `apps/api/tsconfig.scenario.json` и сборка `bun build apps/api/server.ts --target=bun --external @opentelemetry/api` прошли. Результаты сборки записаны во временный каталог.

### Local Code Review

Проверены изменения относительно `2e218c09e0`, включая новые файлы. Подтверждены порядок зависимостей, авторизация до обработчика и после получения блокировок, расширение через Startup, отсутствие нового доступа к списаниям, сопоставление маршрутов SDK и повторное чтение в обеих сессиях. Штатный механизм Consistency обновил карточку, дополнительные подписки не потребовались. Блокирующих замечаний нет.

### Pull Request

- [x] [PR #626](https://github.com/singlepagestartup/singlepagestartup/pull/626) · [Описание и результаты проверок](../../prs/singlepage/626_description.md)

### Final Status

- [x] All phases completed
- [x] All automated verification passed
- [x] Project status verified as Code Review

**Last updated** 2026-12-30T08:35:54Z
