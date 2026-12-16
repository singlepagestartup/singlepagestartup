---
repository: singlepagestartup
issue_number: 504
status: Research in Review
created: 2026-12-15
---

# Issue: При деплое создавать в Cloudflare DNS-записи для Google Search Console, Bing Webmaster Tools и Яндекс Вебмастера

## Metadata

**URL**: https://github.com/singlepagestartup/singlepagestartup/issues/504
**Issue**: #504
**Status**: Research in Review
**Created**: 2026-12-15
**Priority**: medium
**Size**: large
**Type**: feature

---

## Problem to Solve

Владелец проекта один раз добавляет сайт в трёх кабинетах и копирует параметры подтверждения в настройки деплоя. При запуске публичного сайта деплоер создаёт записи в Cloudflare. Владелец возвращается в кабинеты и подтверждает права. Пароли и ключи API поисковых сервисов деплоеру не нужны.

## Key Details

### 1. Получите параметры в каждом кабинете

Войдите в каждый сервис под учётной записью владельца сайта. В примере сайт открывается по адресу `https://example.com/`, а зона Cloudflare — `example.com`.

1. **[Google Search Console](https://search.google.com/search-console)**. Выберите «Добавить ресурс» → «Доменный ресурс». Введите `example.com` без протокола и пути. В [ручной настройке DNS](https://support.google.com/webmasters/answer/9008080?hl=ru) выберите **TXT**. Скопируйте всю строку вместе с `google-site-verification=`.
2. **[Bing Webmaster Tools](https://www.bing.com/webmasters/)**. Выберите **Add your site manually**, введите `https://example.com/` и нажмите **Add**. Откройте [Add CNAME record to DNS](https://www.bing.com/webmasters/help/add-and-verify-site-12184f8b). Скопируйте имя записи и адрес назначения. Если Bing показывает только код для домена `example.com`, полное имя будет `<код-Bing>.example.com`. К полному имени домен второй раз не добавляйте.
3. **[Яндекс Вебмастер](https://webmaster.yandex.ru/)**. Нажмите «Добавить сайт», введите `https://example.com/` и выберите [«TXT-запись в DNS»](https://yandex.ru/support/webmaster/ru/service/rights). Скопируйте всю строку, сохранив двоеточие и пробел после `yandex-verification`.

### 2. Заполните настройки деплоя

Пример для `tools/deployer/.env` после реализации задачи. Замените домен и значения в угловых скобках своими данными. Имена DNS-записей указывайте полностью, без `https://`, пути и точки на конце. Для корня зоны вместо `@` укажите сам домен. Внешние кавычки в этом файле не нужны.

```dotenv
DOMAIN=example.com
HOST_SERVICE_SUBDOMAIN=

GOOGLE_SEARCH_CONSOLE_TXT_NAME=example.com
GOOGLE_SEARCH_CONSOLE_TXT_VALUE=google-site-verification=<код-Google>

BING_WEBMASTER_CNAME_NAME=<код-Bing>.example.com
BING_WEBMASTER_CNAME_TARGET=verify.bing.com

YANDEX_WEBMASTER_TXT_NAME=example.com
YANDEX_WEBMASTER_TXT_VALUE=yandex-verification: <код-Яндекса>
```

**Если сайт на поддомене**, сверьте имя каждой записи с выбранным ресурсом. Например, для `https://www.example.com/` [доменный ресурс Google](https://support.google.com/webmasters/answer/34592?hl=ru) охватывает `example.com` и все его поддомены. Подтверждайте его только при наличии прав на весь домен. В этом примере `HOST_SERVICE_SUBDOMAIN=www`, `GOOGLE_SEARCH_CONSOLE_TXT_NAME=example.com`, а `YANDEX_WEBMASTER_TXT_NAME=www.example.com`. Для Bing возьмите точное имя из кабинета.

### 3. Проверьте записи после деплоя

| Сервис | Тип   | Имя в зоне `example.com` | Содержимое или цель                                                                                                                                                                                                 |
| ------ | ----- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Google | TXT   | `@`                      | `google-site-verification=<код-Google>`                                                                                                                                                                             |
| Bing   | CNAME | `<код-Bing>`             | [`verify.bing.com`](https://github.com/Domain-Connect/Templates/blob/master/bing.com.bingwebmasterdpoo.json#L12-L17), [DNS only](https://developers.cloudflare.com/dns/proxy-status/use-cases/#domain-verification) |
| Яндекс | TXT   | `@`                      | [`yandex-verification: <код-Яндекса>`](https://yandex.ru/dev/webmaster/doc/ru/concepts/verification)                                                                                                                |

Запустите деплой. Как только запись сервиса появится в публичном DNS, вернитесь в его кабинет. В Google и Яндексе нажмите «Подтвердить», в Bing — **Verify**. Если запись ещё не видна, повторите проверку позже. Сохраните записи после подтверждения. В каждом кабинете проверьте, добавлена ли карта сайта, и при необходимости отправьте `https://example.com/sitemap.xml` со своим доменом.

## Implementation Notes

В `.github/workflows/ansible.yml` добавить шесть ключей в существующий блок `env` шага **Add deployer production settings to env file**.

```yaml
env:
  GOOGLE_SEARCH_CONSOLE_TXT_NAME: ${{ vars.GOOGLE_SEARCH_CONSOLE_TXT_NAME }}
  GOOGLE_SEARCH_CONSOLE_TXT_VALUE: ${{ vars.GOOGLE_SEARCH_CONSOLE_TXT_VALUE }}
  BING_WEBMASTER_CNAME_NAME: ${{ vars.BING_WEBMASTER_CNAME_NAME }}
  BING_WEBMASTER_CNAME_TARGET: ${{ vars.BING_WEBMASTER_CNAME_TARGET }}
  YANDEX_WEBMASTER_TXT_NAME: ${{ vars.YANDEX_WEBMASTER_TXT_NAME }}
  YANDEX_WEBMASTER_TXT_VALUE: ${{ vars.YANDEX_WEBMASTER_TXT_VALUE }}
```

Те же имена добавить в `tools/deployer/.env.example`, список `VARIABLES` в `tools/deployer/github_deployer.sh` и массив `settings` в шаге для production. При очистке параметров в `.env` удалять их устаревшие значения из GitHub Actions. В `tools/deployer/host.sh` передать значения в Ansible. Для доступа к зоне использовать существующие секреты `ROOT_CLOUDFLARE_ACCOUNT_EMAIL` и `ROOT_CLOUDFLARE_ACCOUNT_API_KEY`. Включить инструкцию в `tools/deployer/README.md`.

## Критерии приёмки

- [ ] При первом деплое с данными из трёх кабинетов Cloudflare получает две отдельные TXT-записи на одном имени и CNAME с `proxied: false`. Все три кабинета подтверждают права после проверки владельцем.
- [ ] Повторный запуск не создаёт дубликатов и сохраняет остальные записи, включая TXT для почты. При конфликте CNAME деплоер сообщает имя записи и оставляет её без изменений.
- [ ] Пустую пару деплоер пропускает. Если заполнено только одно поле или имя выходит за пределы зоны, деплоер указывает ошибку для этого сервиса и продолжает с остальными.
- [ ] В preview и для других DNS-провайдеров шаг пропускается. Для публичного сайта проверяются `/robots.txt`, ссылка на `/sitemap.xml` и доступность карты или индекса карт.
- [ ] В отчёте по каждому сервису видно, опубликована ли запись в DNS. Подтверждение прав владелец проверяет в самом сервисе.
