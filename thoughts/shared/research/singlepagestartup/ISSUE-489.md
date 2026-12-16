---
date: 2026-12-14T02:51:00+03:00
researcher: flakecode
git_commit: beba6ef53135013778a688b6ecaae0f7147a806d
branch: codex/issue-489-private-files
repository: singlepagestartup
topic: "Потоковая выдача приватных файлов по ролям для блога и чатов"
tags: [research, codebase, file-storage, rbac, social, blog]
status: complete
last_updated: 2026-12-14
last_updated_by: flakecode
---

# Research: Потоковая выдача приватных файлов по ролям для блога и чатов

**Date**: 2026-12-14
**Researcher**: flakecode
**Git Commit**: beba6ef53135013778a688b6ecaae0f7147a806d
**Branch**: codex/issue-489-private-files
**Repository**: singlepagestartup

## Research Question

Кто может получить приватный файл, как хранится вложение группы и как браузер читает материалы статьи?

## Summary

У File Storage есть отдельное приватное хранилище. RBAC разрешает чтение владельцу или по точному пути с ID получателя и файла. Пользователям одной роли нужны разные пути. В обычном чате проверка участия защищает список сообщений, а загрузка вложения создаёт публичный файл. Рабочие чаты и обучение сотрудников используют отдельную проверку права на сообщение.

## Detailed Findings

### Хранилище и передача

- `libs/providers/file-storage/src/lib/private/index.ts:8–59` исключает публичный каталог и символьную ссылку, проверяет размер и SHA-256. Прочитанный файл целиком хранится в памяти.
- В `libs/modules/file-storage/models/file/backend/app/api/src/lib/` операция `service/singlepage/private-content.ts:57–102,127–169` сохраняет UUID, размер, хеш и метку `private:<id>`. `repository.ts:18–42` исключает такие строки из обычного чтения. `controller/singlepage/content/index.ts:8–29` работает с обычной записью и загружает весь файл даже для HEAD. Отдельная публичная выдача работает через Bun.file.
- В `apps/api/app.ts:114–131` публичная статика подключена до RBAC. Список `libs/modules/rbac/models/permission/backend/app/api/src/lib/service/singlepage/http-cache-exclude-routes.ts:10–28` исключает охраняемые контроллерами маршруты и File Storage из кэша ответов.

### Роли и участие

Далее пути RBAC приведены от `libs/modules/rbac/models/subject/backend/app/api/src/lib/`.

- `controller/singlepage/index.ts:321–335` и `../../middlewares/src/lib/request-signed-in-subject/index.ts:10–35` сверяют ID из URL с действующим Bearer JWT. `service/singlepage/protected-file.ts:7–81` проверяет связь owner либо совпадение HTTP-метода и полного пути через Permission, Role и Subject. Заказ выдаёт покупателю такие разрешения в `service/singlepage/ecommerce/order/work/index.ts:331–355`. В `controller/singlepage/protected-file.ts:12–25` GET и HEAD читают файл целиком, Range не обрабатывается.
- Под `controller/singlepage/social-module/profile/find-by-id/chat/find-by-id/message/` обработчик `find.ts:51–63,215` проверяет членство профиля в чате или административный доступ и привязку ветки. `create.ts:357–390` и `update.ts:120–175` используют публичный File SDK. `service/singlepage/social-module/chat/messages.ts:69–116,181–226` собирает файлы по связям с сообщениями.
- `service/singlepage/ecommerce/customer-work/media.ts:84–112` записывает приватный файл и владельца. В `index.ts:1229–1339` того же каталога проверяются права на диалог, связь сообщения с веткой и хеш вложения. Полномочия зависят от заказа, сотрудника или рабочего пространства.

### Блог и браузер

- В `libs/modules/blog/models/article/frontend/component/src/lib/singlepage/overview-default/Component.tsx:60` статья получает файлы через размещения default. В `libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/me/blog-module/article/private-content-default/ClientComponent.tsx:9–31` доступ к блоку проверяется по коллекции связей статьи с виджетами. У отдельного файла собственных прав эта проверка не запрашивает.
- `libs/shared/backend/utils/src/lib/authorization/index.ts:3–13` принимает токен из заголовка. В `libs/modules/file-storage/models/file/frontend/component/src/lib/singlepage/authenticated-content/client.tsx:21` браузер получает Blob через SDK. Перемотка внутри него не отправляет запрос серверу. `libs/shared/ui/adapter/src/lib/file-preview/index.tsx:215` выбирает источник для просмотра вложений. У рабочих сообщений есть свой загрузчик с ID ветки и сообщения.
- Гостевой Markdown исключает приватные записи в `libs/modules/file-storage/models/file/frontend/markdown/src/lib/singlepage/default/Markdown.ts:10–67`. В Studio уже есть состояния закрытого блока Blog и карточка вложения File.

## Code References

Тесты в `libs/providers/file-storage/src/lib/private/index.spec.ts:34,51` проверяют каталог и контрольную сумму. В RBAC `service/singlepage/protected-file.spec.ts:30–85` проверяет владельца, отказ и точный HEAD. Сценарии #304 и #418 проверяют публичную выдачу и перенос чеков.

## Architecture Documentation

RBAC связывает Subject, Role, File и Social. File Storage владеет байтами. Порядок зависимостей и расширение через Startup описаны в `.agents/contracts/engineering/module-dependencies.md` и `README.md:291–307`.

## Historical Context (from thoughts/)

Коммит `c5bf960d5d` удалил прежнюю проверку платной статьи из #376. Текущее поведение отличается от проверенного тогда. В #448 описана собственность на файлы заказов.

## Related Research

- [Проверки закрытых статей в #376](ISSUE-376-reviews.md#L159)
- [Рабочие диалоги в #448](ISSUE-448.md)

## Open Questions

Исследование по исходному коду не подтверждает поведение сервера при отмене потока, удалении роли или выходе из группы. Для этого нужны запросы к работающему API.

## Дополнение после ревью 14 декабря 2026 года

Исходный коммит для повторной проверки — `1dc8d4303f`. Проверили редактор, пути чтения статьи, завершение заказа и продление периода.

### Открытая часть статьи и закрытые блоки

[Medium](https://help.medium.com/hc/en-us/articles/360006543813-About-Friend-Links) показывает гостю начало публикации. Автор может отдельно дать полную ссылку. [Документация прежнего API](https://github.com/Medium/medium-api-docs) предупреждает о прекращении поддержки. [«Хакер»](https://xakep.ru/subscribe/) предлагает доступ на период и отдельные статьи, а [«Хакер Старт»](https://xakep.ru/2026/10/23/xakep-start/) открывает подборку материалов. Публичные документы не подтверждают выдачу закрытого текста через гостевые API этих сайтов. Закрытые интерфейсы сторонних сайтов не исследовались.

В SPS клиент `me/blog-module/article/private-content-default/client.tsx` проверял общий путь списка связей. В Blog компонент `articles-to-website-builder-module-widgets/frontend/component/src/lib/singlepage/private/Component.tsx` затем читал Widget обычным запросом. Фильтра по приватным размещениям в репозитории Website Builder не было. В подключённой БД на момент проверки нашлось 124 обычных размещения и одно приватное. Старый демонстрационный блок уже присутствует в публичных данных репозитория.

### Оплата и следующий период

В `rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order` метод `proceed.ts:855` выдаёт роли после оплаты, а `proceed.ts:1275` сохраняет доступ от других активных заказов. В `renewal.ts:109` проверяется подтверждённая оплата и готовится следующий период в последние 24 часа. Подготовка заказа и наступление срока платежа — разные события.

В `ecommerce/models/order/backend/app/api/src/lib/service/singlepage/wallet-settlement.ts:185` была разрешена только разовая покупка. Расчёт с кошелька сохраняет принятые условия и строки покупки, но прежняя проекция не передавала интервал в продление. В Billing есть платёж, валюта и связанный кошелёк. Существующий планировщик запускает проверку заказов. Нового расписания для списаний не требуется.
