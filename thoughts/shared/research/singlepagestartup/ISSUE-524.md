---
date: 2026-12-18T04:29:15+03:00
researcher: flakecode
git_commit: 1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14
branch: main
repository: singlepagestartup
topic: "RBAC: убрать refresh-токены из Web Storage и сохранить доступ к существующим аккаунтам"
tags: [research, codebase, rbac, subject, sdk, host, mcp, startup]
status: complete
last_updated: 2026-12-18
last_updated_by: flakecode
---

# Research: #524. Хранение и продление браузерных сессий RBAC

- **Date**: 2026-12-18
- **Researcher**: flakecode
- **Git Commit**: `1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14`
- **Branch**: `main`
- **Repository**: `singlepagestartup`

## Research Question

Как браузер продлевает сессию, где остаётся refresh-токен и от каких контрактов зависит сохранение прежнего аккаунта при обновлении? [Задача #524](https://github.com/singlepagestartup/singlepagestartup/issues/524) охватывает также гостей, несколько вкладок, выход, Google, собственные настройки Startup и клиентов без браузера.

## Summary

Токен доступа (access JWT) разрешает обычные запросы. Refresh-токен позволяет получить следующую пару токенов без ввода пароля. Оба указывают на `Subject` — запись участника в RBAC. С ней связаны профиль, роли и способы входа. При продлении по действующему refresh-токену сервер сохраняет ID прежнего Subject. Повторная регистрация не требуется.

[Отчёт CodeQL № 88](https://github.com/singlepagestartup/singlepagestartup/security/code-scanning/88) открыт на исследованном коммите в `main`. Проверка указывает на запись в `localStorage` после входа по паролю, регистрации и обмена OAuth. [PR #523](https://github.com/singlepagestartup/singlepagestartup/pull/523) уже слит. Скрипт на странице может прочитать этот секрет. Сведений о краже токенов в задаче нет. Риск при выполнении постороннего скрипта описан в [рекомендациях OWASP по сессиям](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html#the-localstorage-api).

Фактически запись выполняют шесть операций. Пять из них дополнительно сохраняют результат в журнале событий в `sessionStorage`. В изолированной проверке двух вкладок три операции снова записали пару после выхода. На сервере проверка отзыва при продлении зависит от поля, которое исключено из ответа SDK.

### Уточнение владельца от 18 декабря

Сохраняем ID и связи аккаунта. Пользователю с действующим access доступна прежняя сессия до истечения или отзыва. Старый refresh удаляется вместе с диагностическими копиями без обмена. При следующем входе пароль или привязанный Google возвращает прежний Subject. Если у гостя не было способа входа, новая сессия может не получить его корзину. Удаление прежних записей можно вынести из SDK после обновления всех проектов. Обработка недействительной сессии нужна постоянно.

Ниже приведены наблюдения на исходном коммите. Сценарий непрерывного переноса снят с приёмки.

## Detailed Findings

Ниже пути с префиксами `sdk/`, `frontend/` и `backend/` отсчитываются от `libs/modules/rbac/models/subject/`. В таблице пути клиентских операций отсчитываются от `sdk/client/src/lib/singlepage/authentication/`.

### Две записи в браузере

[Общий обработчик](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/rbac/models/subject/sdk/client/src/lib/singlepage/authentication/persist-authentication-tokens.ts#L21-L89) пишет refresh в `localStorage["rbac.subject.refresh"]` на строке 39. Короткий JWT он записывает в доступную для JavaScript cookie `rbac.subject.jwt` на стороне сайта. Срок cookie следует из `exp`. После записи или очистки клиент посылает событие `sps-rbac-auth-storage-change`.

| Операция и исходный файл                                | Refresh в localStorage | Копия в sessionStorage после выхода | Ответ после выхода в соседней вкладке      |
| ------------------------------------------------------- | ---------------------- | ----------------------------------- | ------------------------------------------ |
| Инициализация, `init.ts:28–64`                          | Да                     | Да                                  | Исходная пара изменилась, запись пропущена |
| Пароль, `email-and-password/authentication.ts:40–70`    | Да                     | Да                                  | Записаны оба токена                        |
| Регистрация, `email-and-password/registration.ts:49–90` | Да                     | Нет                                 | SDK отклонил результат из-за смены сессии  |
| Google, `oauth/exchange.ts:37–68`                       | Да                     | Да                                  | Записаны оба токена                        |
| Кошелёк, `ethereum-virtual-machine/index.ts:37–66`      | Да                     | Да                                  | Записаны оба токена                        |
| Продление, `refresh.ts:37–77`                           | Да                     | Да                                  | Исходная пара изменилась, запись пропущена |

В двух опытах в Chromium 153.0.8010.12 работали клиентские операции SDK, обработчик хранения, React Query и Zustand. Серверный SDK возвращал искусственные значения. Подменены также заголовки, разбор срока и уведомления. В первом опыте после каждой успешной операции проверялось содержимое обоих хранилищ до и после успешного `logout` в той же вкладке. Во втором вкладка A начинала операцию с непустой парой, вкладка B завершала выход, затем A получала ответ. Проверка охватывала записи в браузере. Полные формы и проверка токенов на сервере оставались за её пределами.

Копию создаёт `globalActionsStore`. При стандартных настройках SDK передаёт пару как `result`, а при регистрации передаёт только метаданные. [Хранилище событий](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/shared/frontend/client/store/src/lib/global-actions-store.ts#L34-L209) сохраняет короткие результаты целиком, до 2 000 символов на значение. Снимок ограничен также по числу записей и общему размеру. `logout.ts:36–69` удаляет основную пару и добавляет событие. Прежние события могут остаться. При перезагрузке приложение не восстанавливает из них сессию.

### Когда браузер создаёт гостя

Host монтирует `authentication-init-default` в `apps/host/app/[language]/layout.tsx:65–75`. [Компонент инициализации](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/authentication/init-default/ClientComponent.tsx#L75-L219) оставляет действующий access JWT и запрашивает `me`. После истечения access он ждёт первого чтения хранилища. Если срок refresh ещё не вышел, вызывает `refresh`. Если токена нет или он просрочен, очищает остатки и вызывает `init`. При возврате от Google компонент ждёт обмена одноразового кода.

Пока access действует, перезагрузка сама по себе не доказывает перенос. После его истечения удаление единственного refresh до подтверждения нового способа продления ведёт к созданию гостя. При сбое сети нельзя сделать вывод, что пользователь вышел. Ключ последнего запроса и признак ожидания находятся в одном экземпляре компонента. Общей блокировки между вкладками здесь нет.

- `libs/shared/frontend/client/hooks/src/lib/use-local-storage/index.ts:20–48` различает ещё не прочитанное и пустое хранилище, слушает `storage` и локальное событие. Сама cookie не порождает событие Web Storage.
- `sdk/client/src/lib/singlepage/authentication/me.ts:27–54` при 401 сверяет отправленный Bearer с текущим. При совпадении удаляет access, оставляя шанс на продление. Обработчик 401 при продлении сравнивает отправленный refresh с сохранённым.
- `libs/shared/utils/src/lib/response-pipe.ts:47–108,194–205` для остальных 401 учитывает наличие refresh в localStorage. Неверный пароль не очищает сессию. При сообщении об отзыве обработчик удаляет текущую пару без сверки с исходным запросом.
- `frontend/component/src/lib/singlepage/authentication/email-and-password/registration-form-default/ClientComponent.tsx:167–203,235–264,346–377` отслеживает смену самого JWT при подтверждении почты. Перевыпуск JWT с тем же Subject может сбросить начатое подтверждение.

### Кому принадлежат токены

В `backend/app/api/src/lib/service/singlepage/` метод `init` переиспользует Subject при действующем access. При отсутствии сессии или неудаче проверки он создаёт гостя (`init.ts:60–117`). При повторном использовании он тоже выдаёт пару. Следовательно, пока браузер имеет доступ к короткому токену, он может запросить новую пару через `init` без прежнего refresh.

`refresh.ts:48–96` берёт ID из проверенного refresh, читает Subject, вызывает проверку отзыва, отмечает активность и выдаёт пару с тем же ID. Сервер не отмечает уникальный идентификатор токена (`jti`) как использованный при обмене. По умолчанию access живёт час, refresh после `init` — 28 дней, после остальных операций, включая продление гостя, — сутки. Значения определяет `libs/shared/utils/src/lib/envs/rbac.ts:10–19`. Подпись и проверку типа реализуют `libs/shared/backend/utils/src/lib/jwt-sign/index.ts:23–37` и `jwt-verify/index.ts:38–62`. Старые подписанные токены без `typ` принимаются до истечения их срока.

Для пароля владельца определяет связь с Identity. При повторном входе через Google сервер ищет владельца по стабильному идентификатору Google. Одного совпадения почты недостаточно. Явная привязка Google к существующему аккаунту сохраняет текущую сессию. При регистрации гостю можно добавить способ входа на том же Subject. Поэтому для проверки аккаунта нужны ID и вычисленный сервером признак `authenticated`, а также прежние связи с профилем, ролями и способами входа.

Источники в том же каталоге — `authentication/email-and-password/index.ts:72–128`, `authentication/email-and-password/registration.ts:111–153`, `authentication/oauth/google-account.ts:32–67,131–199`, `authentication/oauth/callback.ts:172–250`, `authentication/me.ts:11–26`. В `index.ts:704–770,823–842` завершение входа обеспечивает профиль и при наличии гостевой сессии объединяет корзины. Обычное продление этих действий не выполняет.

### Что происходит при выходе

По [контракту Subject](../../../../libs/modules/rbac/models/subject/README.md#logout-and-revocation) выход с действующим access отзывает токены этого Subject на всех устройствах. Без действующего access сервер также отвечает `ok`, но не меняет отметку отзыва. В `backend/app/api/src/lib/service/singlepage/logout.ts:40–60` записывается `tokensValidAfter`. Предикат `sdk/model/src/lib/token-revocation.ts:9–25` охватывает всю секунду выхода.

**Проверка отзыва при продлении расходится с этим контрактом.** Внутренний `me` читает запись через внедрённый метод Subject (`service/singlepage/index.ts:672–676`, `me.ts:29–53`). [Сервис продления](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/refresh.ts#L58-L76) читает её через HTTP с операторским заголовком. Ответ на чтение записи исключает отметку отзыва даже для оператора.

| Участок                                                                                                                                                                                  | Что видно в текущей реализации                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `sdk/server/src/lib/singlepage/index.ts:855–860`, `libs/shared/frontend/server/api/src/lib/factory/index.ts:45–66`, `libs/shared/frontend/api/src/lib/actions/find-by-id/index.ts:39–71` | SDK запрашивает запись по HTTP                                                          |
| `backend/app/api/src/lib/configuration.ts:15–21`, `backend/repository/database/src/lib/index.ts:10–13`                                                                                   | У Subject включён `sensitive`. Внутренняя схема содержит отметку, выходная исключает её |
| `libs/shared/backend/api/src/lib/controllers/rest/handler/find-by-id/index.ts:47–55`, `libs/shared/backend/api/src/lib/output-schema/index.ts:28–49`                                     | Обработчик применяет выходную схему и к привилегированному запросу                      |
| `backend/app/api/src/lib/service/singlepage/refresh.spec.ts:11–25,139–160`                                                                                                               | Тест подменяет SDK и сам передаёт отметку                                               |

На искусственном Subject с заполненной отметкой вызов настоящей `applyOutputSchema` с конфигурацией `sensitive: true`, выходной схемой Subject и признаком привилегированного запроса сохранил ID и исключил отметку. При отсутствии поля предикат возвращает `false`. Вывод о пути продления основан на коде и проверке схемы. Сквозного опыта с настоящим API и базой не было.

Отдельно остаётся порядок конкурентных операций. В `refresh.ts:58–96` и `init.ts:60–102` проверка предшествует асинхронной записи активности и подписи. Выход меняет отметку отдельной операцией. Сопоставление `iat` с отметкой само по себе не связывает результат с моментом начала запроса. Cookie с атрибутом `HttpOnly` устанавливает сервер, и JavaScript не может прочитать её значение. Сравнение в JavaScript, которое защищает локальную запись сегодня, не контролирует обработку браузером заголовка `Set-Cookie`. [Правила Set-Cookie](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)

### Host, API и границы сайта

По умолчанию браузер обращается к `NEXT_PUBLIC_API_SERVICE_URL`, сервер использует `API_SERVICE_URL`. В поставляемой конфигурации это публичный HTTPS-адрес и внутренний `http://api:4000` соответственно. См. `sdk/model/src/lib/index.ts:32–33`, `libs/shared/utils/src/lib/envs/host.ts:1–8,18–22`, `tools/deployer/host/host.env.local.j2:1–8`. Для статической сборки есть цель `apps/host/project.json:36–46`. Наличие постоянно работающего сервера Next.js нельзя вывести из одного факта использования SDK.

При входе через Google уже используется отдельная HttpOnly cookie с одноразовым кодом на 120 секунд. Callback выставляет её на API, обмен удаляет. Флаг `RBAC_OAUTH_EXCHANGE_CODE_IN_QUERY` касается только этого кода. См. `backend/app/api/src/lib/controller/singlepage/authentication/oauth/cookie.ts:9–17`, `callback.ts:32–39`, `exchange.ts:26–46,54–85`, `libs/shared/utils/src/lib/envs/rbac.ts:43–53`. Среди переменных OAuth в `tools/deployer/api.sh:49–54,183–186` и `tools/deployer/api/api.env.j2:46–63` этот флаг не передаётся.

Изолированная проверка в Chromium с перехватом всех запросов использовала искусственную cookie без `Domain`, с `HttpOnly`, `Path=/`, `SameSite=Lax` и `Secure` на HTTPS. Cookie заранее установлена на адрес API. Страница Host отправляла POST с `credentials: "include"`, ответы разрешали точный Origin. В таблице показана отправка cookie, первичная установка с другого сайта не проверялась.

| Host → API                                               | POST к API | POST к Host |
| -------------------------------------------------------- | ---------- | ----------- |
| `http://localhost:3000` → `http://localhost:4000`        | Да         | Да          |
| `https://shop.example.test` → `https://api.example.test` | Да         | Нет         |
| `https://shop.example.test` → `https://api.other.test`   | Нет        | Нет         |
| Оба на `https://shop.example.test`                       | Да         | Да          |

Порты разделяют localStorage, но не cookie. Разные поддомены могут относиться к одному сайту при разных Origin. На другом сайте действуют ограничения сторонних cookie даже при разрешённом CORS. [RFC 6265 §8.5](https://www.rfc-editor.org/rfc/rfc6265.html#section-8.5), [MDN о CORS и cookie](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS#third-party_cookies)

В `apps/api/app.ts:71–99` включены запросы с учётными данными. Пока `API_CORS_ALLOWED_ORIGINS` пуст, `libs/shared/backend/utils/src/lib/cors-origin/index.ts:16–44` возвращает любой корректный HTTP(S) Origin. Непустой список ограничивает чтение ответа браузером. Автоматическая отправка секрета добавляет отдельное требование к защите от подделки межсайтовых запросов (CSRF), включая запросы с соседних поддоменов. Разрешение заголовка `X-CSRF-Token` само по себе ничего не проверяет. [Инструкция по развёртыванию](../../../../tools/deployer/README.md#browser-origins-for-the-api), [OWASP о CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)

## Code References

- `sdk/server/src/lib/singlepage/authentication/refresh.ts:10–58` отправляет multipart-поле `data` с JSON, содержащим `refresh`. Сервер возвращает HTTP 201 с `{ data: { jwt, refresh } }` и `Cache-Control: no-store`. Отсутствие refresh в корректном теле даёт 400. Неверный тип или истёкший токен дают 401. Для отсутствующего Subject сервис использует ошибку Not Found (`libs/shared/backend/utils/src/lib/http-error/type/index.ts:3–16`).
- `backend/app/api/src/lib/controller/singlepage/authentication/` содержит обработчики `init.ts:13–30`, `refresh.ts:13–40`, `oauth/exchange.ts:16–47`, `ethereum-virtual-machine/index.ts:13–36`, `email-and-password/authentication/index.ts:13–36` и `email-and-password/registration/index.ts:117–139`. Все шесть успешных выдач пары используют 201 и `data`. В `sdk/model/src/lib/paths.yaml:461–481,502–535,629–667,797–830` для четырёх операций указаны 200 и пара без внешнего поля `data`. Общий OpenAPI ссылается на эти описания в `apps/openapi/openapi.yaml:171–192`.
- `apps/mcp/lib/oauth.ts:748–769,898–964,1115–1125` использует серверный SDK для входа и продления. MCP хранит пару RBAC на сервере и отдельно выдаёт свои OAuth-токены. Внутренний обмен `oauth.ts:490–540` работает с access. В `apps/mcp/lib/oauth-authentication-page.ts:176–190` отладочная страница сохраняет токены MCP. Это отдельный протокол.
- `apps/api/create_rbac_subject.sh:180–198`, `apps/api/delete_rbac_subject.sh:75–82` извлекают только JWT. Telegram и Agent подписывают access для запросов (`apps/telegram/src/lib/telegram-bot.ts:435–453`, `libs/modules/agent/models/agent/backend/app/api/src/lib/service/singlepage/index.ts:616–623`).

## Architecture Documentation

В `apps/api/app.ts:43–69,127–145` собираются модули и общие middleware. RBAC Subject владеет сессией. Controller связывает HTTP с операцией, Subject Service определяет владельца, проверяет сессию и координирует запись. Реестр Startup выбирает реализации. Глобальный `is-authorized` решает вопрос доступа. В `libs/middlewares/src/lib/is-authorized/routes/singlepage.ts:26–55` перечислены операции аутентификации, которые проводят собственные проверки. Обычная авторизация API читает только заголовок `Authorization` (`libs/shared/backend/utils/src/lib/authorization/index.ts:11–13`).

В браузере `libs/shared/frontend/client/utils/src/lib/authorization/headers.ts:1–15` читает access из cookie и формирует Bearer. Серверный рендеринг и выдача закрытых файлов используют тот же access (`frontend/component/src/lib/singlepage/authentication/me-default/server.tsx:9–26`, `apps/host/app/api/private-media/[...media]/route.ts:41–53`). В `apps/host/src/components/revalidation/ClientComponent.tsx:18–22,139–157,165–189,235–263` изменение access переключает подписки WebSocket. Для прежнего Subject запросы обновляются, при смене владельца кеш сбрасывается. Эти читатели не используют refresh напрямую.

Точки расширения и границы ответственности описаны в [контракте backend](../../../../.agents/contracts/engineering/backend-code-style.md#operation-names-and-ownership), [правилах frontend](../../../../.agents/contracts/engineering/frontend-components.md#client-state-cache-and-realtime) и [порядке зависимостей](../../../../.agents/contracts/engineering/module-dependencies.md). Host подключает компоненты RBAC. Пакеты shared не владеют бизнес-логикой сессий.

- `backend/app/api/src/lib/bootstrap.ts:24–30,61–78` и `service/singlepage/index.ts:86–112,660–770` подключают реализации Startup. Классы в `service/startup/{init,refresh,logout}.ts` наследуют базовые операции.
- `sdk/client/src/lib/startup/index.ts:3–23` публикует API и функции чтения, записи и очистки токенов. `sdk/server/src/lib/startup/index.ts:1–12` наследует серверный API. Проект, переопределивший эти методы или формы, может продолжить использовать старую форму данных. Пустой реестр `frontend/component/src/lib/startup/variants.ts:1` в этом репозитории ничего не говорит о переопределениях в других установках.

### Совместимость при обновлении и откате

Исходный контракт взят из `main`. Данные о версиях дочерних установок в задаче отсутствуют. По [правилам совместимости](../../../../.agents/contracts/engineering/backend-code-style.md#migration-baseline) состояние локальной базы не подтверждает выпуск версии.

| Сочетание                                                    | Следствие из действующих контрактов                                                                                      |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Прежний браузер и API, переставший возвращать refresh в JSON | Старому SDK нечего передать в следующее продление. MCP по-прежнему нужна пара в JSON при серверном вызове                |
| Клиент, ожидающий cookie с HttpOnly, и прежний API           | API возвращает пару в теле, cookie для продления не устанавливает. Успешный HTTP-статус не подтверждает перенос          |
| Действующий access и старый refresh                          | Страница открывается по access. Обновлённый клиент удаляет старый refresh. После истечения access потребуется вход       |
| Истёкший access и действующий старый refresh                 | Новый клиент пропускает обмен. `init` создаёт гостя до повторного входа                                                  |
| Старая вкладка остаётся открытой                             | После следующей выдачи пары старый SDK может вновь записать refresh. У каждой вкладки собственный диагностический снимок |
| Откат на прежний клиент после удаления старой записи         | Клиент не может прочитать HttpOnly. После истечения access он теряет возможность продлить сессию прежним способом        |

Сначала требуется API с поддержкой cookie, затем Host и клиентские переопределения Startup. Откат прежнего клиента и API требует повторного входа. Удалённые токены не восстанавливаются.

### Что проверено

На Node.js 24.22.3 прошли 338 тестов в 46 наборах. Проверку можно повторить из корня репозитория.

```bash
node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand \
  --projects libs/modules/rbac libs/shared/frontend/client/store libs/shared/utils libs/shared/backend/utils apps/host apps/mcp apps/api libs/shared/frontend/client/api \
  --testPathPatterns='(rbac/models/subject/.*/(authentication/.*|token-revocation|refresh|logout|init)|apps/api/specs/singlepage/subject-access|apps/host/app/api/private-media/.*/route|libs/shared/frontend/client/api/src/lib/consistency/index|global-actions-store|response-pipe(.server)?|cors-origin/index|apps/host/src/components/revalidation/ClientComponent|apps/mcp/lib/(oauth|session-store))\.spec\.tsx?$' --silent
```

- `sdk/client/src/lib/singlepage/authentication/persist-authentication-tokens.spec.ts:63–165` фиксирует текущую запись в localStorage, очистку и защиту от части поздних ответов. Тесты `init-default/ClientComponent.spec.tsx:94–234` и `me-default/client-lifetime.spec.tsx:55–85` проверяют выбор действия и истечение access.
- `apps/api/specs/singlepage/subject-access.spec.ts:281–323` проверяет отзыв access. `apps/mcp/lib/oauth.spec.ts:609–710` проверяет обновление и конкурирующие запросы MCP. Это отдельные проверки, они не проходят весь путь от выхода браузера до отказа RBAC в продлении.
- `sdk/server/src/lib/singlepage/authentication/email-and-password/registration.spec.ts:17–70` имитирует переопределение Startup и проверяет получение пары. В `apps/api/specs/scenario/startup/` нет сценария конкретного дочернего проекта.
- [Сценарий OAuth](https://github.com/singlepagestartup/singlepagestartup/blob/1d35c45db0875fb2a8e0791a4ef1b74fc97bfa14/apps/api/specs/scenario/singlepagestartup/issue-213/oauth.scenario.spec.ts#L168-L188) проверяет однократное погашение кода двумя процессами и возврат пары. Он прочитан, но в этот запуск не входил.

Опыты в Chromium и проверка схемы выполнялись отдельно от Jest. Приёмка #524 остаётся открытой. Обновление реальной установки, Google с действующим провайдером, продление и отзыв через подключённую БД, одновременное продление в двух вкладках, откат и новый запуск CodeQL после исправления не проверялись.

## Historical Context (from thoughts/)

Исследование #305 описывает прежнюю запись cookie самим API. В текущем коде осталась очистка старой cookie при выходе. #311 предшествует разделению типов токенов и отзыву. #280 описывает прежний выбор аккаунта Google по совпадению почты. В [версии README из задачи](https://github.com/singlepagestartup/singlepagestartup/blob/9c530cb8dbe05e8fad05ed6935460e9388bbaee8/libs/modules/rbac/models/subject/README.md#session-credentials) раздел о хранении по-прежнему актуален. Для привязки аккаунтов действует [нынешний контракт Google](../../../../libs/modules/rbac/models/subject/README.md#oauth-subject-resolution-rules).

## Related Research

- [#305. Cookie API и Host](ISSUE-305.md)
- [#311. Типы токенов и отзыв](ISSUE-311.md)
- [#280. Регистрация и владение адресом](ISSUE-280.md)
- [#316. Сроки и хранение токенов MCP](ISSUE-316.md)

## Open Questions

1. Какой адрес доступен браузеру в каждой поддерживаемой установке, в том числе у проектов с API на отдельном сайте? Есть ли у них маршрут к API на домене сайта? Одна cookie API с `SameSite=Lax` не покрывает все четыре конфигурации.
2. Какая версия дочернего проекта с собственными Startup-операциями доступна для сквозной проверки и отката? Пока проверяем через локальное переопределение Startup.
