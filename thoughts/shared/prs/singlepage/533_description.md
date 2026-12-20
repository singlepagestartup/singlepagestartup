## Summary

Closes #524

Браузер получает refresh-токен только в HttpOnly cookie API. После обновления допустим повторный вход. Действующий access остаётся до истечения или отзыва. Пользователь возвращается к прежнему Subject через привязанный способ входа. Прежний гость может потерять доступ к незавершённой корзине.

## Changes

- Инициализация гостя, пароль, регистрация, кошелёк, обмен OAuth и продление используют один контракт браузерной сессии. Сервисам и MCP по-прежнему доступна пара в JSON.
- Сервер проверяет источник запроса и выбранную cookie. При продлении он читает закрытую отметку отзыва через действующую реализацию Subject до и после подписи.
- SDK удаляет старый refresh и диагностические копии. В журнале остаются метаданные операции. Запоздалый ответ не заменяет новый вход. Обычный 401 инициирует проверку текущего пользователя.
- Обновлены [контракт Subject](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-524/libs/modules/rbac/models/subject/README.md#session-credentials), OpenAPI, [исследование](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-524/thoughts/shared/research/singlepagestartup/ISSUE-524.md) и [план](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-524/thoughts/shared/plans/singlepagestartup/ISSUE-524.md).
- Добавлены [браузерные BDD-сценарии](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-524/tools/testing/authentication/README.md) и правило предлагать их в переписке до Code Review. В каждом предложении нужно описать исходное состояние, действия пользователя и видимый результат.

## Verification

- [x] `npm run test:browser:authentication` прошёл 4 из 4 сценариев в Chromium на локальных Host и API. После регистрации и нового входа сохранились Subject и корзина. Заказ виден только владельцу. Для гостя и второго покупателя список пуст, прямой запрос к API владельца получил 401. Второй аккаунт на тот же email отклонён с 409. После восстановления по ссылке из письма работает только новый пароль. Проверена очистка тестовых данных.
- [x] `bash tools/testing/wallet-deposit.sh` проверил пополнение, баланс и письмо после переноса общих настроек Chromium и локальных серверов. Прошли ESLint, Prettier, проверка shell-скриптов и `node tools/agents/code-placement.mjs`.
- [ ] При проверке TypeScript API вместе с браузерными фикстурами остались две известные ошибки в сценарии #213 и Telegram. В новых файлах ошибок нет.

На предыдущей ревизии проверены изменения приложения.

- [x] 366 тестов в 49 наборах Jest по [команде из исследования](https://github.com/singlepagestartup/singlepagestartup/blob/codex/issue-524/thoughts/shared/research/singlepagestartup/ISSUE-524.md#что-проверено), включая переопределение Startup и серверный SDK.
- [x] Chromium 153, две вкладки, разные порты. Локальные Hono и SDK с тестовым сервисом выдачи JWT. Проверены очистка обоих хранилищ, продление, шесть задержанных ответов после выхода и переход к гостю при потере cookie.
- [x] PostgreSQL разработки, отдельная транзакция с тестовым Subject. Продление сохранило ID. После logout отклонены исходный и обновлённый refresh. Проверены закрытость отметки и откат.
- [x] `npm run host:build -- --skip-nx-cache`, TypeScript Host, ESLint изменённых файлов, формат изменённых участков, `node tools/agents/code-placement.mjs`, Redocly bundle. Bun собрал API и MCP с внешним `@opentelemetry/api`.
- [ ] `npm run test:unit:scoped` прошёл 5 081 из 5 082 тестов. На исходном `1d35c45` воспроизведено то же расхождение в `stripe-payment.spec.ts:579` по `maxNetworkRetries: 0`.
- [ ] `tsc --noEmit -p apps/api/tsconfig.json` возвращает те же две ошибки в сценарии #213 и Telegram, что и на исходном коммите. `npm run check:module-dependencies` показывает пять прежних нарушений в Billing и RBAC Execution.
- [ ] Вход реальным аккаунтом Google, сверка ролей, профиля, покупок и привязок на дочерней установке, проверка её прокси и отката.

## Downstream migration

Обновите установки с Host и переопределениями Startup. Старый клиент не отправляет обязательный для браузера `X-SPS-Session`. Настройте точные доверенные Origin и HTTPS на одном сайте для Host и публичного адреса API, включая Google callback. Прокси должен передавать заголовки и cookie. Сначала выпустите API, сразу за ним Host и перезагрузите старые вкладки.

Наследуйте операции клиентского SDK либо передавайте `browserSession` при выдаче и выходе. Продление в браузере принимает `{}`. Удалите собственное хранение refresh и журналирование ответов. Проверьте прежний ID Subject при входе, гостевое продление, выход в другой вкладке и MCP. Откатывайте обе части вместе, затем войдите снова.

Если проект меняет демонстрационный каталог, формы или письма, адаптируйте тестовые данные и названия элементов. Запустите сценарии с локальной почтой и тестовой оплатой. Если у проекта свой процесс ревью, добавьте предложение браузерных сценариев до передачи PR на проверку.

## Notes

[Результат CodeQL для текущей ревизии](https://github.com/singlepagestartup/singlepagestartup/pull/533/checks) проверяется отдельно от [предупреждения № 88 в main](https://github.com/singlepagestartup/singlepagestartup/security/code-scanning/88). Правила не подавлялись. Первичная проверка типов Host и итоговая сборка прошли. Дополнительный повтор отдельного `tsc` Host остановлен из-за нагрузки на память.

Миграций БД нет. После обновления всех проектов можно отдельно удалить `removeLegacyAuthenticationStorage`. Штатная обработка истечения сессии и выхода остаётся.
