---
date: 2026-11-30T22:43:44+03:00
researcher: flakecode
git_commit: 3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169
branch: codex/issue-448-wallet-settlements
repository: singlepagestartup
topic: "Расчётные кошельки магазинов и денежные операции заказов после PR #444"
tags: [research, billing, ecommerce, rbac, agent, wallet, checkout]
status: complete
last_updated: 2026-12-03
last_updated_by: flakecode
---

# Исследование #448. Расчётные кошельки и история операций заказа

**Дата** 30 ноября 2026 года · **Исследователь** flakecode

**Репозиторий** singlepagestartup · **Ветка** `codex/issue-448-wallet-settlements` · **Версия кода** [`3b66bab1a5`](https://github.com/singlepagestartup/singlepagestartup/commit/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169)

## Research Question

Какие части [#448](https://github.com/singlepagestartup/singlepagestartup/issues/448) уже работают после слияния #444? Как связаны принятые условия покупки, подтверждённая оплата и затраты исполнителя? Какие данные и проверки ещё нужны магазину, покупателю и клиентскому приложению?

## Summary

В `main` уже есть двусторонняя проводка по кошелькам, резервы на работу ИИ, подтверждение внешнего платежа и сохранённая цена покупки. PR #444 добавил в карточку покупателя фактические списания за его задачи. При общей задаче карточка не знает, какая часть списания относится к какому заказу. Критерии #448 требуют явного распределения, расчётного кошелька магазина и перевода от имени владельца счёта без обязательных магазина и задачи. [Передача из #442](https://github.com/singlepagestartup/singlepagestartup/issues/448#issuecomment-7289676580) · [Расчёт в карточке](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/token-expenses.ts#L21).

## Валюты счетов и курсы

Кошелёк уже хранит остатки по нескольким валютам. Сейчас первое зачисление открывает остаток в поступившей валюте. Для #448 нужны выбор разрешённых валют при создании счёта, проверка совместимости счетов при переводе, отдельный обмен с фиксацией обеих сумм и история дневных курсов. Курсы в main используются при расчёте цены работы и стоимости токенов. На ветке #448 есть загрузка и хранение тестовых наблюдений по расписанию, настройки валюты и контракт подключения внешнего источника. Явный обмен и выдача дневных свечей остаются в планировании. [Исследование валют, обмена и дневных свечей](ISSUE-448-currency-exchange.md).

## Интерфейс покупателя и магазина

[Отдельное исследование фронтенда с эскизами](ISSUE-448-frontend.md) показывает реальные маршруты покупателя и продавца, доступные действия и состояния на телефоне. У продавца уже есть блок «Оплата» с внешними платежами и счетами при финансовом доступе. У покупателя — карточка со сводкой и чеком. В личном кабинете нужна отдельная страница перевода без заказа. К исследованию приложены эскизы этой страницы, оплаты из кошелька, истории оплат и возвратов, настроек магазина и частичного возврата. Отдельно разобрана видимость затрат на ИИ.

## Detailed Findings

### Как проходят деньги сегодня

**Billing.** Сервис создаёт или находит основные кошельки двух разных Subject. Под блокировками он проверяет доступный остаток с учётом резервов, уменьшает один баланс, увеличивает другой на ту же сумму и сохраняет квитанцию со ссылками на оба кошелька. Сумма в базе — `numeric(38,12)`. Инициатор, плательщик и получатель записываются отдельно. Обязательны магазин и задача. Повтор с теми же условиями возвращает квитанцию по паре `(storeId, operationKey)`. При смене суммы, валюты, основания, участника или задачи сервис возвращает конфликт. [Схема](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/models/transaction/backend/repository/database/src/lib/schema.ts#L63) · [Сверка повтора](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/models/transaction/backend/app/api/src/lib/service/singlepage/work-ledger.ts#L86) · [Проведение](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/models/transaction/backend/app/api/src/lib/service/singlepage/work-ledger.ts#L119) · [Граница транзакции PostgreSQL](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/repository.ts#L1273).

**Владелец и полномочия.** У кошелька один владелец, у Subject не более одного основного кошелька. Владелец магазина может редактировать каталог, а роль `crm-manager-finance` даёт чтение расходов задач. Существующая команда финансирования провайдера проверяет владельца магазина, использует инициатора как плательщика и определяет получателя по подключению провайдера. Команда требует задачу. Общей команды для перевода от имени другого счёта через клиентский SDK пока нет. [Ограничения владения](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/relations/subjects-to-billing-module-wallets/backend/repository/database/src/lib/schema.ts#L19) · [Права магазина](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/relations/subjects-to-ecommerce-module-stores/README.md#L25) · [Команда финансирования](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/provider-connections/index.ts#L657) · [Закрытый контроллер Transaction](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/models/transaction/backend/app/api/src/lib/controller/singlepage/index.ts#L6).

**Внешний checkout.** Снимок покупки фиксирует цену строки, валюту, долю заказа, продавца и магазин-исполнителя. Поле `orderAmount` повторяется в снимках строк одного заказа. Карточка берёт его один раз, а среди попыток предпочитает успешную. Расчёт считается подтверждённым при `PaymentIntent.succeeded` и `Invoice.paid`. Обработчик учитывает уже подтверждённые доли при повторе уведомления. Отдельно исполняется покупка пакета пополнения — она зачисляет купленный объём на баланс. Публикация чека открывает файл владельцу заказа. Эти три действия имеют разные последствия для остатков. [Снимок строки](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/checkout.ts#L937) · [Выбор попытки](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/customer-details/checkout.ts#L91) · [Сумма заказа](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/customer-details/index.ts#L159) · [Подтверждённая оплата](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/models/payment-intent/sdk/model/src/lib/index.ts#L69) · [Повтор подтверждения](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/models/payment-intent/backend/app/api/src/lib/service/singlepage/settlement.ts#L150) · [Пополнение](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/proceed.ts#L956) · [Чек](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/work/index.ts#L999).

**Работа ИИ.** Заказ сохраняет формулу из предложения магазина. При запуске попытки сервис сверяет задачу, покупателя, магазин и валюту, выбирает плательщика и фиксирует условия и предел резерва. Итоговый расчёт использует подтверждённое потребление и сохранённый тариф. Стоимость вызова в USD, её эквивалент в валюте кошелька и сумма по тарифу могут различаться. Квитанции оплаты работы и оплаты провайдера сохраняются отдельно, когда такие проводки есть. При неизвестном результате резерв остаётся открытым до сверки. Квитанция резерва хранит конкретные кошельки, но при проведении сервис снова находит основные кошельки по Subject. Возврат неиспользованного аванса провайдера уже существует. Возврат покупателю части оплаты за товар требует связи с исходной покупкой. [Принятый тариф](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/customer-work/index.ts#L2994) · [Резерв попытки](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/agent/models/work-attempt/backend/app/api/src/lib/service/singlepage/index.ts#L938) · [Окончательный расчёт](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/agent/models/work-attempt/backend/app/api/src/lib/service/singlepage/index.ts#L1035) · [Сверка](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/agent/models/work-attempt/backend/app/api/src/lib/service/singlepage/index.ts#L1844) · [Выбор кошельков при проведении](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/models/transaction/backend/app/api/src/lib/service/singlepage/work-ledger.ts#L58) · [Возврат аванса](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/models/transaction/backend/app/api/src/lib/service/singlepage/work-ledger.ts#L366).

### Что видно в заказе после #444

Клиентский и серверный SDK Subject запрашивают `includeCustomerDetails`. Сервер сверяет Subject токена с адресатом запроса и отбирает его заказы из истории. Профиль используется, например, чтобы показать сохранённый результат работы. Доступ к финансовой истории покупателя определяется связью Subject с заказом. [Отбор заказов](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/controller/singlepage/ecommerce-module/order/list.ts#L83) · [Серверный SDK](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/sdk/server/src/lib/singlepage/ecommerce-module/order/list.ts#L19) · [Клиентский SDK](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/sdk/client/src/lib/singlepage/ecommerce-module/order/list.ts#L61) · [Результат в профиле](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/work/index.ts#L1328).

Для токенового заказа `checkout.tokenExpenses` суммирует только `posted`-переводы с назначением `agent-work`, отправленные покупателем по задачам заказа в этом магазине. Затраты другого плательщика и резервы сюда не входят. Если оплаченная задача общая или валюта неоднозначна, сумма отсутствует. При известной валюте и отсутствии списаний сумма может быть нулевой. Этот расчёт использует также сводка о заказе в диалоге. Тест карточки сохраняет дробное значение `14.5625`; округление токенов выполняется при отображении. [Подсчёт и отбрасывание неоднозначных долей](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/token-expenses.ts#L12) · [Сводка в диалоге](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/customer-work/order-summary.ts#L75) · [Тест карточки](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/customer-details.spec.ts#L593) · [Форматирование](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/me/ecommerce-module/order/detail/customer-default/OrderCheckoutDetails.tsx#L62).

### Сценарии приёмки и оставшийся объём

| Сценарий | Что должен получить потребитель #448 | Что предстоит реализовать или проверить |
| --- | --- | --- |
| Товар и возврат | Покупатель платит 100, продавец получает 100. Возврат 20 даёт итог 80. Повтор возвращает прежний результат. | Проведение оплаты на расчётный кошелёк, обратная операция по исходным сторонам, предел совокупного возврата и назначение обеих записей в заказе. |
| Внешняя оплата | Подтверждённая оплата учитывается один раз по сохранённой доле заказа. | Показать её в одной истории с внутренними операциями. Повтор webhook и поздняя привязка чека дают ноль дополнительных списаний. Старая попытка без снимка может не содержать доказуемой доли. |
| Работа ИИ | При резерве 12 и затратах 8 заказ показывает затраты 8 отдельно от платежа покупателя 15. При неопределённом результате резерв остаётся до сверки. | Зафиксировать стороны при принятии обязательства и отнести расходы к нужному заказу. Резерв даёт ноль в итогах. Платёж 15 имеет собственное основание — действующий сервис ограничивает проведение за работу размером резерва. |
| Два счёта под одним логином | В разделе «Переводы» личного кабинета уполномоченный инициатор переводит 50 между двумя Subject. Балансы меняются на −50 и +50, постороннему инициатору операция недоступна. | Полномочие на списание с конкретного счёта, явный выбор кошельков, основание и ключ повтора без магазина, заказа и задачи. |
| Выплата держателю | Эмитент перечисляет 10 держателю. Доли двух покупок в сумме дают 10, хотя продавцом мог быть другой магазин. | Сохранить фактические стороны и ограничить сумму долей проведённой суммой в её валюте. Ожидаемый доход, рост оценки и извещение о внешней выплате сами по себе не создают перевод. |
| Конкурентный повтор и частичный сбой | Одна проводка и одно распределение. Недостаток средств с учётом резервов и конфликт условий не меняют балансы. | Установить границу транзакции для проводки и запрошенных долей. Отдельно поддержать привязку уже проведённой операции без повторного движения денег. |
| Существующая установка | Старые заказы, операции и чеки доступны прежним читателям. | Сохранить идентификаторы, старые ключи повторов и права на чеки. Описать настройку кошелька, проведение, чтение через SDK и проверку остатков после обновления. |

## Architecture Documentation

По контракту зависимостей Agent может вызывать RBAC, RBAC — Ecommerce и Billing, Ecommerce — Billing. Предложенные в issue связи `stores-to-billing-module-wallets` и `orders-to-billing-module-transactions` отсутствуют в текущем дереве Ecommerce. Первая описывает назначение кошелька. Вторая задаёт операцию, назначение, долю заказа с валютой и, при необходимости, строку. Billing отвечает за остатки и проведение, RBAC — за полномочия инициатора и доступ к результату. Семейные счета и финансовые инструменты служат примерами использования в downstream. Перенос в Tracker остаётся отдельной задачей. [Контракт зависимостей](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/.agents/contracts/engineering/module-dependencies.md#L5) · [Связи Ecommerce](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/ecommerce/README.md#L65).

## Code References

- [Проводки и расчёт остатка](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/models/transaction/backend/app/api/src/lib/service/singlepage/work-ledger.ts#L161) · [Кошельки каждой операции](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/relations/transactions-to-wallets/backend/repository/database/src/lib/schema.ts#L14) · [Совместимость и проверка балансов при обновлении](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/models/transaction/README.md#L9).
- [Сценарии конкурентных резервов и проведения](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/billing/work-ledger.integration.spec.ts#L117) · [Повторные подтверждения Invoice](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/models/payment-intent/backend/app/api/src/lib/service/singlepage/settlement.integration.spec.ts#L104) · [Откат исполнения заказа](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/proceed.integration.spec.ts#L42).
- [Тарифы этапов](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/apps/api/specs/scenario/singlepagestartup/issue-418/stage-pricing.scenario.spec.ts#L292) · [Сверка неизвестного результата](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/apps/api/specs/scenario/singlepagestartup/issue-158/backend-openrouter-billing.scenario.spec.ts#L311) · [Доступ к чекам старых заказов](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/ecommerce/README.md#L83).

**Проверка на этой ветке.** Прошли 37 модульных тестов в четырёх наборах Jest: карточка покупателя, сводка заказа, курс пополнения и обработчики уведомлений провайдеров. Запуск на Node 24.22.3 с `--experimental-vm-modules`. Сценарии PostgreSQL и ИИ выше проверены по исходникам; в этом исследовании они не запускались. Новые сценарии #448 остаются критериями реализации.

## Historical Context

Постановка #448 описывала версию до #444. После слияния появились расчёт токеновых расходов и читающая его карточка. Они дополняют ранее реализованные тарифы и сверку платежей. Изменение от #444 проверено на merge-коммите и по комментарию к issue. [PR #444](https://github.com/singlepagestartup/singlepagestartup/pull/444) · [Комментарий к #448](https://github.com/singlepagestartup/singlepagestartup/issues/448#issuecomment-7289676580).

## Related Research

- [#442 — профиль покупателя, заказы и диалоги](ISSUE-442.md)
- [#418 — финансирование работ и тарифы](ISSUE-418.md)
- [#357 — подтверждённая оплата и исполнение заказа](ISSUE-357.md)

## Open Questions

1. Чем ограничивается уникальность ключа перевода без магазина и какие поля должны совпадать при повторе, включая кошельки, основание и запрошенные доли?
2. Как RBAC задаёт право инициатора на списание с конкретного счёта? В какой момент фиксируются идентификаторы кошельков и их владельцев, чтобы смена настройки действовала только на новые обязательства?
3. Какая запись связывает частичный возврат с оплатой и как при параллельных запросах ограничиваются сумма возвратов и сумма долей? Какая часть операции проводится атомарно и как идемпотентно добавляются поздние привязки?
4. Какой формат SDK различает подтверждённую внешнюю оплату, внутреннюю проводку и резерв, сохраняет точность и показывает только доступные читателю суммы? Как он представляет историческую сумму, долю которой нельзя подтвердить?

## Known Pitfalls (from implementation)

### Повторная загрузка кошелька и вариантов оплаты

В первых прогонах кабинета история кошелька перечитывалась в простое. При расследовании обнаружились два источника лишней работы. Автоматический запрос доступных способов оплаты записывал котировки. Кроме того, общее сообщение об изменении `/api` могло обновить запрос с указанными темами даже при изменении несвязанного модуля.

Запрос доступных способов оплаты теперь только рассчитывает условия. Выбранные условия сохраняются при явном действии пользователя. Запрос истории с заданными темами реагирует на соответствующие уведомления и сохраняет резервное обновление при задержке связи. При проверке в Chrome за два последовательных шестисекундных интервала простоя было 0 и 1 перечитывание.

При изменении банковских экранов стоит проверять и граф импортов. Редактор связи загружал реестр Widget, из которого снова импортировался экран. Динамическая загрузка банковского экрана разорвала этот путь. В проверенных 22 точках входа синхронного обратного импорта больше нет. Системная причина перезагрузок компьютера не установлена. [Протокол браузера](https://github.com/singlepagestartup/singlepagestartup/actions/runs/46552308537/job/142318518158)

## 3 декабря 2026. Как устроены связи в Admin V2

В `origin/main` форма Subject в модульном обзоре RBAC вставляет
`SubjectsToIdentities` с вариантом `admin-v2-table`. Обзор передаёт две
функции открытия формы. Левая использует `data.subjectId`, правая —
`data.identityId`. Фильтр ограничивает запрос текущим Subject. Host
монтирует модульный обзор, а общий компонент строки отвечает за кнопки.

В версии `78f4db2424` строки доступа к провайдеру и строки входа уже
попадали в один список. У строк провайдера признак `readOnly` скрывал
всю область действий вместе с обеими стрелками. Каталог связей выбирал
`ownerId` левым концом, хотя владельца подключения и связанного Subject
могут представлять разные записи. Обычная форма Identity также исключает
учётные данные исходящего провайдера из своего запроса.

Для Wallets, Executions и Files обзор подключал отдельные таблицы.
Для остальных найденных по схеме связей Host использовал список
`ReadOnlyTable`. Эти два пути обходили передачу действий, которая работала
у обычной строки Subject → Identity. Состав кнопок зависит от того, какие
операции предоставляет сервис конкретной связи. Например, отзыв доступа
к провайдеру оставляет запись в его истории, а изменение роли исполнения
затрагивало бы историю выполненной работы.

## Повторяющиеся связи и ограничения строк в #448

Проверка 124 действующих схем охватила 135 пар с учётом полиморфных концов Host Widget. Разных пар 134. Обе связи Ecommerce Order с Billing Transaction используют один и тот же Order ID и один и тот же Transaction ID. У обмена две строки распределения (списано и зачислено) и отдельная запись подтверждения. При переводе подтверждение позволяет вернуть квитанцию при повторном запросе. Только эта пара имела два пакета связи. Связи CRM Task с транзакцией и Task–Stage с транзакцией относятся к разным записям. На момент проверки в sps-lite-7 сохранены два подтверждения и десять денежных распределений.

Введённые в #448 ограничения кратности найдены также у назначений кошельков, исполнителей, файлов, резервов, платежей и задач. Операции оплаты уже используют блокировку заказа или ключа операции; назначение кошелька магазина блокирует область назначения. Этим операциям нужна согласованность при повторе запроса. Для произвольной записи связи повторение конца допустимо. У Subject–Wallet ограничения на основной счёт и владельца, а у Transaction–Wallet ограничение на строку участников присутствовали в main до #448. Они не входят в число добавленных этой веткой ограничений.
