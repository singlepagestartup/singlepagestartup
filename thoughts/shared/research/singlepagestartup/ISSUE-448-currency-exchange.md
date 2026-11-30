---
date: 2026-11-30T23:34:27+03:00
researcher: flakecode
git_commit: 04345f6b75791b4006a7623e64a957fcf2731faf
branch: codex/issue-448-wallet-settlements
repository: singlepagestartup
topic: "Валюты счетов, обмен и дневная история курсов"
tags: [research, billing, wallet, exchange-rate, ohlc]
status: complete
last_updated: 2026-11-30
last_updated_by: flakecode
---

# #448. Валюты счетов, обмен и дневная история курсов

В Billing уже можно хранить несколько валют на одном кошельке. При первом зачислении сервис открывает остаток в поступившей валюте. Владелец пока не может ограничить счёт рублями или разрешить только выбранные валюты. В коде есть курсы для расчёта стоимости работ и токенов. Команда обмена денег на счёте, квитанция с двумя валютами и дневная история курсов входят в объём #448. [Критерии приёмки](../../tickets/singlepagestartup/ISSUE-448.md#сценарии-приёмки) · [Исследованная версия приложения](https://github.com/singlepagestartup/singlepagestartup/commit/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169).

## Что есть в коде

| Участок | Что делает сейчас |
| --- | --- |
| Счёт и остатки | В `Wallet` нет режима счёта. Связь `wallets-to-currencies` хранит суммы по валютам. Репозиторий суммирует записи одной пары «кошелёк, валюта». При первом изменении он добавляет строку без проверки списка разрешённых валют. [Кошелёк](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/models/wallet/backend/repository/database/src/lib/schema.ts#L6) · [Остатки](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/relations/wallets-to-currencies/backend/repository/database/src/lib/schema.ts#L14) · [Чтение и изменение суммы](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/relations/wallets-to-currencies/backend/app/api/src/lib/repository.ts#L10). |
| Перевод | Проведение по основным кошелькам двух субъектов проверяет доступную сумму с учётом резервов, списывает и зачисляет одинаковую сумму в одной валюте. В квитанции и у сторон одна валюта операции. Контроллер кошелька отключает стандартные операции API. [Проведение](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/models/transaction/backend/app/api/src/lib/service/singlepage/work-ledger.ts#L161) · [Схема квитанции](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/models/transaction/backend/repository/database/src/lib/schema.ts#L63) · [Стороны](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/relations/transactions-to-wallets/backend/repository/database/src/lib/schema.ts#L14) · [Контроллер](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/models/wallet/backend/app/api/src/lib/controller/singlepage/index.ts#L6). |
| Цена работы | Тариф CRM для подтверждённых затрат хранит до 20 направленных пар. У каждой есть положительный курс, источник и время наблюдения. Расчёт цены находит точное направление, отклоняет будущий курс и отсутствие нужной пары, умножает затраты на курс и округляет итог. Заказ сохраняет основу расчёта. [Тариф](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/crm/models/stage/sdk/model/src/lib/workflow.ts#L74) · [Расчёт стоимости](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/work/utils.ts#L56) · [Данные заказа](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/work/index.ts#L506). |
| USD и токены | Для оплаты работы сервис берёт цену в USD и объём токенов у эталонного пакета пополнения. Так определяется стоимость токена в USD. Ни покупка пакета, ни расчёт этой пропорции не дают владельцу команду обмена произвольной пары. [Пакет пополнения](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/billing/token-topup-rate.ts#L129) · [Передача из #442](https://github.com/singlepagestartup/singlepagestartup/issues/448#issuecomment-7289676580). |
| Кабинет и checkout | Меню запрашивает токеновый остаток основного кошелька. Смена валюты в корзине выбирает валюту цены товара. В исследованных экранах нет выбора валют счёта, подтверждения обмена или таблицы валютных свечей. [Баланс меню](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/billing/balance.ts#L11) · [Валюты корзины](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/frontend/component/src/lib/singlepage/ecommerce-module/order/list/checkout-default/ClientComponent.tsx#L379) · [Кабинет и эскизы](ISSUE-448-frontend.md#страница-переводы-в-личном-кабинете). |

## Перевод и обмен в личном кабинете

При создании счёта пользователь выбирает одну валюту или список поддерживаемых валют для мультивалютного счёта. Разрешённая валюта может иметь нулевой остаток до первого поступления. Напротив, наличие валюты в общем справочнике ещё не даёт разрешения зачислить её на конкретный счёт.

| Действие | Ожидаемый результат по #448 |
| --- | --- |
| С рублёвого счёта перевести 50 RUB на счёт с RUB и USD | Списание 50 RUB и зачисление 50 RUB, включая первое зачисление рублей. Поиск курса не нужен. |
| Со счёта с RUB и USD отправить USD на счёт только в RUB | Форма объясняет, что получатель принимает только RUB. Сервер отклоняет запрос до проведения. У получателя не появляется остаток в USD, суммы на обоих счетах прежние. |
| Обменять 10 USD по условному курсу 90,25 RUB за 1 USD | До подтверждения видны обе валюты, курс, списание 10 USD и получение 902,50 RUB. В квитанции сохраняются обе суммы и применённый курс с источником и временем. Повтор возвращает эту же квитанцию. |

В форме обычного перевода нужны поддерживаемые валюты обоих счетов и доступный остаток отправителя в выбранной валюте. Для обмена нужен отдельный выбор действия. Если курс изменился до исполнения и прежние условия истекли, пользователь видит новые суммы перед подтверждением. При отсутствии действующего курса обмен провести нельзя. Окончательный расчёт выполняет сервер. [Страница переводов](ISSUE-448-frontend.md#страница-переводы-в-личном-кабинете).

Действующая схема хранит сумму проводки с 12 знаками после запятой. Для отображения и расчёта цены у Currency есть своя точность, по умолчанию два знака, у Telegram Stars — ноль. Для обмена требуется отдельно определить точность курса и момент округления зачисляемой суммы. При повторе запроса квитанция должна сохранить принятые значения, даже если появился новый курс. [Точность валюты](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/shared/utils/src/lib/currency-precision/index.ts#L6) · [Сумма проводки](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/models/transaction/backend/repository/database/src/lib/schema.ts#L63) · [Проверка повтора](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/models/transaction/backend/app/api/src/lib/service/singlepage/work-ledger.ts#L86).

## Что хранит дневная свеча

**Обменный курс** показывает стоимость одной единицы первой валюты во второй. Например, USD/RUB = 90,25 означает 90,25 рубля за доллар. **Дневная свеча OHLC** содержит первое наблюдение за сутки (Open, открытие), самое высокое (High, максимум), самое низкое (Low, минимум) и последнее (Close, закрытие). Для этой таблицы достаточно пары, дня и четырёх значений. [Формат свечей Coinbase](https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles).

Пример для одной пары, одного источника и суток по UTC. В 09:00 курс равен 90, в 11:00 — 93, в 14:00 — 89, в 18:00 — 92.

| Пара | Открытие | Максимум | Минимум | Закрытие |
| --- | ---: | ---: | ---: | ---: |
| USD/RUB | 90 | 93 | 89 | 92 |

Открытие и закрытие определяются временем наблюдения. В изолированной проверке на SQLite четыре значения пришли в другом порядке. Повторная доставка одной записи, котировка RUB/USD и наблюдение следующих суток не изменили строку примера. Для рабочего сервиса нужно определить часовой пояс, порядок наблюдений с одинаковой меткой времени и обработку запоздавших исправлений.

На исходной версии main не было модели истории наблюдений и метода SDK для дневных свечей. Ветка #448 теперь хранит наблюдения и выдаёт их по паре, источнику и промежутку времени. Агрегация в дневные свечи остаётся в плане. Снимки курса отдельных заказов покрывают только моменты расчёта цены. Для внутридневных максимума и минимума нужны наблюдения в течение суток либо готовые свечи источника. Одна опубликованная за день ставка не раскрывает колебаний между публикациями. День без данных должен быть различим при чтении истории. [Состав Billing](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/README.md#L27) · [Агрегация наблюдений и готовых свечей в Timescale](https://www.tigerdata.com/docs/reference/toolkit/candlestick_agg/candlestick_agg).

## Источник и частота загрузки

На ветке #448 при создании или редактировании валюты администратор может включить сбор курса и задать вторую валюту, имя источника и интервал в секундах. Сбор выключен по умолчанию. При включении обычный интервал составляет 86400 секунд. Действующий Agent cron проверяет наступившие сроки раз в минуту. Интервал загрузки и частота наблюдений источника независимы. Например, тестовый источник с именем `simulated` возвращает до 24 почасовых значений за одни сутки. После отключения собранная история доступна для чтения. [Настройки и вызов SDK](../../../../libs/modules/billing/models/currency/README.md#scheduled-rate-imports).

Для ручной загрузки и запуска по расписанию действует один контракт Billing. Адаптер получает направленную пару и окно времени и возвращает отметки времени источника и курсы в виде десятичных строк. Сохранение наблюдений и отметки успешной загрузки происходит в одной транзакции. При ошибке интервал можно обработать повторно. Адаптер реального поставщика подключается в Startup. Тестовые и внешние наблюдения различаются по имени источника. [Контракт](../../../../libs/modules/billing/models/currency/sdk/model/src/lib/rates.ts) · [Симулятор](../../../../libs/modules/billing/models/currency/backend/app/api/src/lib/service/singlepage/simulated-rate-source.ts).

| Возможный источник | Что проверено без ключа | Что это даёт |
| --- | --- | --- |
| Frankfurter | Публичный JSON API отдал архивный EUR/USD за 1 февраля 2024 года. В v2 можно указать поставщика, например ЕЦБ. | Датированные справочные курсы для поддерживаемых пар. [Документация](https://frankfurter.dev/) · [Проверенный запрос](https://api.frankfurter.dev/v2/rates?date=2024-02-01&base=EUR&quotes=USD&providers=ecb). |
| Банк России | Открытый XML вернул курс USD в рублях на ту же дату. Ответ содержит дату, код валюты, номинал и стоимость номинала в RUB. | При нормализации курс за одну единицу равен стоимости, делённой на номинал. [Документация](https://www.cbr.ru/development/SXML/) · [Проверенный запрос](https://www.cbr.ru/scripts/XML_daily.asp?date_req=01/02/2024). |

Оба источника подходят для получения ежедневной справочной ставки. Частый опрос одной опубликованной ставки не даёт рыночного максимума и минимума за день. Банк России публикует официальные курсы без обязательства купить или продать валюту по ним. Для рабочего обмена остаётся выбрать источник и условия исполнения. [Банк России о назначении курса](https://www.cbr.ru/eng/currency_base/daily/).

## Что определить при планировании

1. **Действующие кошельки.** Миграция переносит остатки и создаёт основные кошельки. Кроме команд перевода, остаток меняют пополнение и совместимые со старыми клиентами записи. Как назначить режим старым счетам, включая пустые, сохранить существующие суммы и резервы и проверять разрешённые валюты во всех путях записи? По старым суммам нельзя восстановить разрешение на валюту, которой счёт ещё не пользовался. [Миграция и совместимые записи](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/backend/repository/database/src/lib/migrate-provider-wallets.ts#L93) · [Зачисление купленного пакета](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/proceed.ts#L1110).
2. **Проведение обмена.** Доступен ли обмен между остатками одного кошелька, с зачислением на другой разрешённый счёт или в обоих случаях? Кто предоставляет получаемую валюту и где учитывается встречная сумма? Это определяет стороны проводок и условия проверки достаточности средств. Текущий перевод требует двух разных субъектов и одной суммы. [Условия проведения](https://github.com/singlepagestartup/singlepagestartup/blob/3b66bab1a5bc01d0d6cbd3a4b76c5220a0ce4169/libs/modules/billing/models/transaction/backend/app/api/src/lib/service/singlepage/work-ledger.ts#L78).
3. **Курсы.** Какой внешний источник подключить для каждой рабочей пары, по какому курсу можно подтвердить обмен и сколько действует предложение? Отдельно нужны граница дня и правила чтения неполных или исправленных свечей. Дневное закрытие само по себе не задаёт курс исполнения конкретной операции.

**Проверка на ветке.** Прошёл 31 модульный тест в пяти наборах Jest для тарифов работы, курса пополнения, точной арифметики и выбора валюты в корзине. Три теста работы с файлами исключены из выборки. Значения свечи и пример обмена проверены отдельно на искусственных данных. Обмен кошелька и выдача истории через SDK остаются критериями реализации.
