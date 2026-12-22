---
repository: singlepagestartup
issue_number: 534
status: Research Needed
created: 2026-12-18
---

# Issue #534: RBAC: удалить removeLegacyAuthenticationStorage после обновления всех проектов

## Metadata

**URL**: https://github.com/singlepagestartup/singlepagestartup/issues/534
**Status**: Research Needed
**Created**: 2026-12-18
**Priority**: low
**Size**: small
**Type**: refactoring

---

Связано с #524 и #533.

## Problem to Solve

После перехода на HttpOnly cookie клиент при запуске удаляет старый ключ `rbac.subject.refresh` из `localStorage`. Если в диагностическом снимке `global-actions-store` в `sessionStorage` есть поле `refresh`, клиент удаляет весь снимок. Эту временную очистку выполняет `removeLegacyAuthenticationStorage`. Она не завершает сессию и не переносит токены.

## Key Details

Приступать после обновления **всех зависимых проектов**. Для каждой установки зафиксировать версию и дату выпуска Host и API с изменениями #533 или их эквивалентом. Проверить, что переопределения Startup больше не записывают refresh-токены в Web Storage и не зависят от этой функции.

Слияние в `main` само по себе не подтверждает обновление установок. У пользователей, которые не открывали сайт после обновления, в браузере может сохраниться старый токен. Перед удалением проверить, когда истекают последние такие токены с учётом настроек каждого проекта и отзыва сессий. Пока старые токены могут оставаться действительными, сохранить очистку.

## Implementation Notes

### Что убрать

Все пути ниже указаны относительно [модели Subject](https://github.com/singlepagestartup/singlepagestartup/tree/b325ce9ec969821a87b34846ed388cfd102e8894/libs/modules/rbac/models/subject).

- [ ] Удалить функцию из `sdk/client/src/lib/singlepage/authentication/persist-authentication-tokens.ts`.
- [ ] Удалить её экспорты из `sdk/client/src/lib/singlepage/index.ts` и `sdk/client/src/lib/startup/index.ts`.
- [ ] Удалить импорт и вызов из `frontend/component/src/lib/singlepage/authentication/init-default/ClientComponent.tsx`.
- [ ] Убрать мок в `ClientComponent.spec.tsx` и проверки временной очистки в `persist-authentication-tokens.spec.ts`. Обновить раздел об обновлении в `README.md` модели Subject.

### Что сохранить

Оставить HttpOnly cookie, `rbac.subject.session`, обработку истечения и отзыва сессии, выход, синхронизацию вкладок и защиту диагностики от записи токенов. Повторный вход допустим. Аккаунт, роли, профиль, заказы и привязанные способы входа должны сохраниться. Миграция данных аккаунтов не требуется.

### Как проверить

- [ ] В исполняемом коде и тестах нет импортов, вызовов или экспортов `removeLegacyAuthenticationStorage`. Проходят тесты клиентского SDK и инициализации Subject.
- [ ] Запустить `npm run test:browser:authentication`. Гостевая корзина сохраняется после регистрации и повторного входа. Заказ видит только владелец. Повторная регистрация отклоняется. После восстановления подходит только новый пароль.
- [ ] В двух вкладках проверить продление и выход. После выхода прежняя сессия не восстанавливается. При повторном входе открывается прежний Subject. В чистом браузере после входа и продления refresh-токен не появляется в Web Storage или диагностическом снимке.
