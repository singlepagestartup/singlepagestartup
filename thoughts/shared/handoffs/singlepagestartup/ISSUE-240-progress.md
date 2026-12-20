---
issue_number: 240
issue_title: "Fix scoped test lanes: scenario specs in the unit lane, unwired shared backend specs, env-dependent MCP test, scenario runner leaks"
start_date: 2026-12-19T22:58:00Z
plan_file: thoughts/shared/plans/singlepagestartup/ISSUE-240.md
status: in_progress
---

# Implementation Progress: ISSUE-240

**Started**: 2026-12-19
**Plan**: [ISSUE-240](../../plans/singlepagestartup/ISSUE-240.md)

## Phase Progress

### Phase 1: Buyer journeys in Chromium

- [x] Started: 2026-12-19T22:58:00Z
- [ ] Completed
- [x] Browser baseline verified in Chromium
- [ ] Verify remaining phase criteria for API and project overrides

Рабочая ветка `codex/issue-240-browser-bdd` начинается с `10c1eb1c87`. В GitHub задача находится в In Dev. [Комментарий к плану](https://github.com/singlepagestartup/singlepagestartup/issues/240#issuecomment-7875925951) относится к версии перед браузерным пилотом.

### Как воспроизвести результат

[Сценарии и исходные данные](../../../../tools/testing/authentication/README.md) относятся к Chromium и русским страницам SPS. На момент копирования 19 декабря 2026 года (UTC) в базе было 84 страницы, 6 товаров, 532 записи файлов, 302 субъекта, 32 идентификатора, 15 заказов, 8 кошельков и 24 статьи. Для урока «Частота кадров.webm» потребовался оригинал из локального закрытого хранилища. Размер 41 909 байт и SHA-256 совпали с записью о файле.

В этом worktree PostgreSQL слушает на `127.0.0.1:55420`, Redis на `127.0.0.1:56420`. Пароли и ключи остаются в локальной конфигурации. Команды поднимают Host и API на время проверки. Серверы основной ветки и её база для тестовых записей не используются. Для ручной проверки есть отдельный локальный Host на порту 3101 и API на 4101. В каталоге по адресу `/ru/framework/services` нажмите «Консультант».

```bash
export RAYON_NUM_THREADS=3 TOKIO_WORKER_THREADS=3 KV_COMMAND_TIMEOUT_MS=2000
npm run test:browser:authentication
npm run test:browser:publications
npm run test:browser:consultant
npm run test:browser:consultant:live
bash tools/testing/wallet-deposit.sh
SPS_STORE_SERVICE_ARTIFACTS=.artifacts/store-1 npm run test:browser:store-service:live
```

Эти параметры относятся к локальному прогону на машине с параллельно запущенным проектом. Первый запуск исходных четырёх проверок дал один успех, два таймаута и ошибку 500 при регистрации. Одновременно работал исследовательский браузер, в журнале встречались ответы 503 при таймауте Redis 250 мс. Связь каждой ошибки с Redis не установлена. Повторные запуски проходили по одному. В журналах оставались предупреждения о доставке уведомлений и заполнении метаданных. Письма проверялись только в локальном приёмнике.

### Исходный прогон до добавления магазина

До добавления заказа у сотрудника прошли все 12 сценариев. Сумма времени последних отдельных запусков составила 7 минут 54 секунды. Это измерение на машине разработки с параллельной работой в основной ветке.

| Набор                          | Прошло |    Время |
| ------------------------------ | -----: | -------: |
| `test:browser:authentication`  | 6 из 6 | 221,58 с |
| `test:browser:publications`    | 3 из 3 | 128,32 с |
| `test:browser:consultant`      | 1 из 1 |  41,07 с |
| `test:browser:consultant:live` | 1 из 1 |  45,35 с |
| `wallet-deposit.sh`            | 1 из 1 |  37,31 с |

### Что видно в браузере

| Кто и что проверял                                                  | Фактический результат                                                                                                                                               |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Посетитель меняет пароль или повторяет регистрацию                  | Новый пароль вернул доступ к исходному аккаунту. Старый пароль отклонён. Повторная регистрация с другим паролем получила 409.                                       |
| Гость добавляет 178,27 ₽, регистрируется и входит в другом браузере | До и после входа совпали товар, ссылка, банк, RUB, сумма и итог. Удалённая позиция после обновления не вернулась.                                                   |
| Покупатель оплачивает 241,59 ₽                                      | Владелец увидел свой комментарий и открыл скачанный чек в Chromium. Гость и другой покупатель не получили заказ и чек даже по ссылкам владельца.                    |
| Покупатель пополняет один из двух счетов                            | Dummy зачислил сумму один раз. Баланс второго счёта остался прежним. Локальный SES принял по одному письму покупателю и администратору.                             |
| Новый пользователь входит из раздела чатов                          | После входа и повторного открытия раздела вместо приглашения виден пустой список чатов.                                                                             |
| Подписчик отключает продление                                       | После перезагрузки видны прежние даты и «Продление отключено». Chromium воспроизвёл защищённый урок.                                                                |
| Читатель добавляет подписку из статьи                               | Одна позиция от «Школы видео» по 12,5 V осталась в корзине после перезагрузки.                                                                                      |
| Автор публикует статью с закрытым PNG                               | Скачанные байты совпали с загрузкой. Гость получил 401, другой аккаунт получил 404. Оба ответа пусты, имя файла не выдано.                                          |
| Гость выбирает услугу через «Каталог» в панели консультанта         | Описание, название и цена совпали с карточкой. После перезагрузки предложение сохранилось. Второй посетитель не увидел выбора первого.                              |
| Гость просит назвать цену без оформления заказа                     | Консультант назвал «Обложка для YouTube» и 500 ₽. На второй вопрос вспомнил название канала «Лесной компас» и описал работу дизайнера. Список заказов остался пуст. |

### Доступ к тестовому OpenAI

По указанию владельца для разработки и тестов SPS используются выделенные тестовые ключи OpenAI с лимитами на стороне провайдера. Повторно согласовывать расходы на такие проверки не требуется. Для простого вопроса о каталоге используется текстовая модель GPT‑6.2 Sol с уровнем рассуждения High. Генерацию изображения проверять отдельно, только когда она нужна для сценария. Значения ключей не включать в документы, консоль и Git.

До настройки основного магазина кнопка «Консультант» приводила к 404. В базе была старая воронка без привязки к магазину и без исполнителя для ответов в чате. В копии для #240 создан сотрудник «Консультант магазина», назначен один этап «Консультация по ассортименту» в воронке «Подбор услуги по каталогу». Резерв магазина на запрос составляет 0,75 USD. Исполнителю подключены тестовый OpenAI и счёт для расчётов. Сведения о товаре и цена взяты из действующего каталога. Основная база, исходная воронка и файлы поставки данных не менялись.

В последнем сценарии гость назвал канал «Лесной компас» и спросил цену обложки. Во втором вопросе попросил вспомнить название и объяснить, что входит в услугу. Модель правильно назвала канал и цену 500 ₽, объяснила выбор одной из трёх идей и внесение правок. Обе реплики появились в чате. После них список «Мои заказы» остался пустым.

Вместе с пробными запусками проведены четыре разговора. Все шесть ответов `gpt-6.2-sol` имеют статус `delivered` и идентификатор запроса провайдера. По тарифам приложения последняя пара ответов стоила 0,007576 USD, все шесть ответов стоили 0,022312 USD. Счёт провайдера отдельно не сверялся. Изображения не генерировались.

На двух снимках Chromium уведомление «Новое сообщение в чате» частично перекрывало поле ввода уже открытого диалога. При проверке продолжения разговора второй вопрос отправился. Сбой отправки не подтверждён.

После очистки обычных сценариев и сохранения четырёх разговоров с моделью в базе 307 субъектов, 33 идентификатора, 9 кошельков, 21 чат, 10 задач CRM и 15 заказов. В копии остались тестовый консультант, его подключение, счёт, настройка резерва, воронка, покупатели, задачи и история расчётов. В закрытое хранилище из исходного проекта скопирован только файл урока. Остальные вложения сценарии создают сами.

### Проверка регистрации и настройки магазина

Первым в каталоге и в запуске идёт гость с пополнением на 178,27 ₽. При отправке формы без кода браузер вернул фокус в обязательное поле. В соседней вкладке гость по-прежнему видел свою корзину. После ввода кода и повторного входа в другом браузере товар, сумма, банк и валюта совпали. Этот сценарий запущен повторно с новой проверкой и прошёл.

В локальной базе администратор создал страницу `modules-bdd-240`, подключил публичный макет и виджет товара. В новом магазине `academic-tomato-canid-4562` создан товар `competitive-aqua-gull-1714`. Другой посетитель увидел название, магазин, расчёт на 5 ₽ и кнопку добавления в корзину. Для фиксированной цены настроены сотрудник, счёт выплат USD, тестовый OpenAI, SinglePageStartup MCP и воронка `otvet-o-modulyah-singlepagestartup` с двумя этапами на GPT-6.2 Sol High.

Администратор получил 500 ₽ через Dummy, перевёл в магазин 50 ₽. Первая попытка обменять 300 ₽ на 3 USD закончилась отказом при доступном остатке 0 USD на обменном счёте банка. В этой копии базы сервис биллинга внёс 12 тестовых USD в резерв демобанка. После обмена и перевода со счёта администратора на оплату работ в магазин поступило 2,50 USD. Владелец видит остаток 150 ₽ и 0,50 USD. Тест использует существующий резерв и не пополняет его автоматически.

### Заказ информации о модулях

В первой воронке сотрудник сообщил число модулей, но не прислал черновик. У покупателя осталось 10 ₽. Для следующей проверки администратор связал услугу с воронкой «Модули SPS по запросу». В ней три этапа — проверка GitHub, подготовка PDF и выдача оплаченного результата. Первый заказ сохранил прежнюю воронку.

В отдельном контексте Chromium другой покупатель зарегистрировался по коду из письма, пополнил личный счёт на 10 ₽ через Dummy, добавил услугу на новой странице и перешёл в чат. Обмен токена и MCP прошли от имени покупателя. Временный инструмент открыл публичный каталог `libs/modules` ветки `main` в отдельном контексте Chromium без cookies покупателя. Ответ GitHub содержал 15 каталогов. Модель работала с тестовым подключением OpenAI.

При автоматическом входе на этап PDF сотрудник сообщил, что инструмент недоступен. Сообщение покупателя о сортировке по алфавиту запустило новое чтение GitHub. Покупатель открыл черновик в чате и увидел счёт на 5 ₽. До подтверждения на счёте покупателя было 10 ₽, после подтверждения осталось 5 ₽. В кассе магазина стало 55 ₽ вместо 50 ₽. В скачанном оригинале проверены все 15 названий и ссылка на [каталог](https://github.com/singlepagestartup/singlepagestartup/tree/main/libs/modules).

Есть расхождение в диалоге. Покупатель уже скачал оплаченный оригинал, а в ответ на просьбу повторить список сотрудник сообщил, что этап выдачи ещё не начался. Сразу после подтверждения получения PDF сотрудник предложил приложить документ. Только следующий вопрос привёл к повторному чтению GitHub и ответу со всеми 15 именами. В сценарии покупатель отдельно подтверждает получение и задаёт вопрос. Автоматический ответ при переходе между этапами требует отдельной проверки.

### Повторение одной командой

Первый запуск `npm run test:browser:store-service:live` от публикации страницы до повторного ответа в чате прошёл за 346,12 с. Услуга опубликована по адресу `/ru/sps-modules-487643b2/profound-teal-puffin-3198`. На этот раз сотрудник предложил варианты оформления, после выбора выпустил черновик и счёт. Получив подтверждение покупателя, сообщил, что оригинал доступен. Затем перечитал GitHub по уточняющему вопросу. И PDF, и сообщение содержали 15 имён и ссылку на источник.

Второй полный прогон занял 523,39 с. Новая страница `/ru/sps-modules-ea3215a5/local-yellow-ape-6874` открылась покупателю в отдельной сессии. После ответа на уточнение тест проверил ещё один вызов MCP от этого же покупателя и остаток 55 ₽ через кабинет владельца. Заказ оставил на счёте для работ 2,46091877 USD из 2,50 USD. Это сумма по учёту приложения. Внешний счёт провайдера отдельно не проверялся. Журналы содержали отложенные уведомления, отказы доступа, ответы 404 для отдельных запросов страниц и сообщения Next.js об обрыве потока. Оба заказа прошли. В тесте нет проверки отсутствия всех сетевых ошибок.

Сценарий гостя с пополнением повторён после выделения общей формы входа. На проверку вместе со стартом серверов ушло 49,69 с. После двух полных запусков и первой настройки магазина в обменном резерве демобанка осталось 3 USD.

При отдельной проверке на странице первого магазина зарегистрировался ещё один покупатель. Он открыл новый чат, получил и оплатил свой PDF, задал дополнительный вопрос и получил перечень из GitHub. В кассе стало 60 ₽ после двух заказов по 5 ₽, на счёте нового покупателя осталось 5 ₽. В журнале были таймауты Consistency и `ECONNRESET` на стороне Host. Прогон завершился за 559,63 с без повтора платежа. Для снимка ответа увеличена высота окна Chromium, чтобы в кадре были видны вопрос, весь перечень и ссылка.

В локальной настройке `SPS_TEST_OPENAI_CONFIG` указан путь к файлу с тестовым подключением. Ключ в документы и сценарии не копировался. Для этого предложения покупатель пополняет счёт в рублях. Отдельного товара для покупки токенов в демокаталоге нет. Стоимость обращений к модели покрывает магазин.

### Граничные случаи платной услуги

Для [пяти проверок](../../../../tools/testing/authentication/README.md#граничные-случаи-при-заказе) используется опубликованная услуга первого магазина. В локальном файле окружения для #240 задан путь `SPS_STORE_SERVICE_TARGET` к описанию этой услуги. Выполните команду из корня проекта.

```bash
SPS_STORE_SERVICE_ARTIFACTS=.artifacts/edges-1 npm run test:browser:store-service:edges:live
```

Во время первого прохода в Chromium покупатель с 4,99 ₽ получил черновик и счёт на 5 ₽. После выбора кошелька он увидел предупреждение, кнопка «Получить условия оплаты» была неактивна. В отдельной вкладке остались 4,99 ₽. Покупатель добавил 5,01 ₽ на тот же счёт.

Две вкладки подготовили оплату одного заказа. Вкладка с задержанным запросом получила ответ 409 после того, как другая получила 200. После обновления в чате были одно подтверждение, один оригинал и один чек. Повторно оплатить счёт через чат нельзя. В выписке одно списание на 5 ₽ и два пополнения. Остаток составляет 5 ₽. Во время этого прохода в кассе магазина стало 65 ₽ вместо 60 ₽. Одновременная обработка запросов и повтор с тем же ключом операции требуют отдельных проверок.

Другой авторизованный посетитель увидел «Заказ недоступен» и «Чат недоступен». Полученный покупателем адрес файла вернул другому посетителю 401, адрес этого же вложения в контексте второго посетителя вернул 404. Оба ответа были без имени файла и с телом длиной ноль байт. У покупателя тот же адрес вернул 200 и 15 037 байт.

Для отдельного заказа браузер MCP получил 503 при запросе каталога GitHub. Сотрудник объяснил, что не может подтвердить число и имена каталогов. Он предложил подготовить PDF за 5 ₽ после проверки. Ни файл, ни счёт не появились. После восстановления доступа покупатель задал вопрос в прежней переписке, сотрудник получил 200 и сообщил число каталогов (15) со ссылкой на `libs/modules`. Баланс покупателя остался 10 ₽.

В первой попытке получить черновик сотрудник подтвердил формат, но не прикрепил файл. За 150 секунд счёт не появился. Когда покупатель явно подтвердил отправку и попросил сам PDF и счёт, сотрудник выдал оба. В сценарии покупатель теперь явно подтверждает отправку при выборе оформления. Устойчивость выдачи при других формулировках остаётся открытым вопросом. В журнале локальных серверов во время прохода были таймауты Consistency и предупреждения об отложенной доставке уведомлений.

В повторном запуске `npm run test:browser:store-service:edges:live` оба сценария прошли на новых аккаунтах за 340,14 с. Проверка сбоя GitHub и восстановления заняла 87,81 с. Проверка оплаты и доступа заняла 237,22 с. Черновик пришёл после первого сообщения с подтверждением формата и отправки. Два подтверждения одного счёта дали 200 и 409. В выписке было одно списание 5 ₽, в чате один чек и оригинал. После оплаты файл владельца прочитан и сверен с GitHub. Два обращения из другого аккаунта вернули 401 и 404 без данных. Сессия второго покупателя осталась активной. Снимки и PDF сохранены локально в `.artifacts/240/edges-final/`.

### Проверка наследования

В [проектных шагах](../../../../tools/testing/authentication/startup/steps.mjs) временно заменены `openCart` и `readSubscription` по примеру из README. Общий `subscription.cart` прошёл, затем отклонил 10 вместо 1 с указанием поля `quantity`. После удаления замен стандартный сценарий прошёл снова. Отрицательная проверка учитывается отдельно от обычных прогонов.

### Границы проверки

- Авторизация, русские подписи и часть путей ещё привязаны к демомагазину. Реальный дочерний проект не запускался.
- В оплате участвовал Dummy. Повторное подтверждение заказа из двух вкладок проверено. Истечение доступа, отказ платёжного провайдера и внешняя почтовая доставка требуют самостоятельных сценариев.
- В копии базы осталась страница `/ru/ai-chat/projects`. Старый виджет создания проекта убран в коммите `a956bca8f7` (#442). У гостя и у нового пользователя на этой странице видны сведения об обработке материалов и ссылки внизу страницы. Текущий путь проходит через «Каталог агентов» и «Консультант».
- Команды Jest, Nx и `test:file` остаются в следующих фазах. Для первой группы нижних проверок нужно воспроизвести ошибку сохранения корзины, ошибочную сумму и доступ второго пользователя. Сопоставлять их со сквозными сценариями по тому, какой отдельный сбой обнаруживает каждая проверка.

### Phase 2: Isolation and lower-level checks

- [ ] Verify remaining runners, teardown and behavior-specific coverage.

### Phase 3: Test selection

- [ ] Verify Nx project selection.

### Phase 4: Single-file execution

- [ ] Verify the command and editor task.

### Проверка оплаты, доступа к файлам и работы сотрудника после браузерного пилота

Проверка 20 декабря 2026 года охватила 672 исходных объявления из 1 515 по оплате, доступу к файлам и работе сотрудника. К ним добавили 14 тестов, куда можно было перенести проверки. При выполнении [плана](../../plans/singlepagestartup/ISSUE-240.md) работу разделили на 666 заданий. В 651 задании агент проверял один тест. Ещё в 15 он работал с группой тестов. Агенты предложили 537 правок и 129 раз рекомендовали оставить тест или передать его на другой уровень. При приёмке часть решений изменили. Например, проверку SQL в истории операций заменили запросами к API с настоящими записями в PostgreSQL.

#### Что проверено

| Участок | Что должен увидеть пользователь или получить клиент API |
| --- | --- |
| Оплата и повтор заказа | После отказа корзина и остаток денег на счёте сохраняются. Повтор с тем же ключом возвращает один платёж. После сбоя уведомления сохраняется резерв. Успешный повтор уменьшает остаток товара с 13 до 11 и создаёт один счёт. |
| Подписки и история операций | Из 101 подписки покупателя за первый проход обрабатываются 100, за второй ещё одна. Другому покупателю продление не назначается. Фильтр владельца применяется до разбивки на страницы. Перевод без задачи CRM виден рядом с оплатой работы. |
| Файлы | Доступ проверен после смены владельца и отзыва прав, в том числе через GET, HEAD и запрос части файла. Старое сообщение открывает свою версию вложения. Получивший отказ пользователь не видит приватное содержимое. |
| Сотрудник и чат | При повторе доставленного ответа возвращается его идентификатор. Другой ответ в той же переписке остаётся на месте. При смене ключа или передаче работы менеджеру запрос не уходит провайдеру. Освобождение резерва дополнительно проверено в тестах платёжного сервиса. |
| Внешние системы | Тесты очереди Telegram проверяют адресата, содержимое и отсутствие отправки при неоднозначной привязке. Реальной отправки в Telegram нет. В тесте сбоя MCP проверены деньги магазина, возможность повтора и закрытие соединения. |

#### Результаты и пределы проверки

- В последних проверенных версиях 169 файлов прошли все 1 802 примера. В это число входят 1 440 примеров основной конфигурации Jest, 293 интеграционных, 59 сценарных и 10 примеров Bun. Это сумма отдельных запусков. В неё входят проверки двух процессов API и платёжного сервиса. Браузерный прогон учитывается отдельно.
- На выбранных изменениях провели 25 экспериментов с намеренными ошибками в процессе Jest. Каждый вызвал падение соответствующего теста. Среди них повторное предложение оплаты, выдача другого файла, пропуск последней подписки, потеря перевода без задачи CRM и сохранение резерва после отказа провайдера.
- В файлах заданий и местах переноса было 1 383 объявления тестов, стало 1 352. В подсчёт входят соседние тесты в тех же файлах. Для сравнения использован один и тот же разбор синтаксиса до и после. Число объявлений с проверками вида `toHaveBeenCalled*`, `toHaveBeenLastCalled*` или чтением `mock.calls` снизилось с 902 до 610. Этот счётчик охватывает и допустимые проверки запросов к внешним системам. По нему нельзя судить о качестве отдельного теста.
- Проверка TypeScript по 166 изменённым и новым файлам прошла. В них устранены и прежние ошибки типов. Команда `npm run check:sdk-imports` нашла 4 566 нарушений в других файлах репозитория. В затронутых файлах замечаний нет.
- Для Startup можно заменить вход, данные и действия на страницах. Сумма, права, число списаний и полученный результат проверяются одинаково. Другие установки фреймворка в этом проходе не запускались.

#### Повторное согласование после замены PDF

При [замене неоплаченного файла](../../../../libs/modules/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/work/index.ts) прежняя попытка оплаты кошельком отменяется в той же транзакции. Счёт и цена сохраняются. Раньше старая попытка блокировала выдачу новых условий с HTTP 409. [Интеграционный тест](../../../../libs/modules/ecommerce/relations/stores-to-products/backend/app/api/src/lib/service/singlepage/bank/settlement.integration.spec.ts) воспроизвёл этот отказ на версии сервиса из `10c1eb1c87`. На исправленной версии повтор публикации того же файла сохраняет новые условия. Повтор оплаты с тем же ключом возвращает тот же чек.

20 декабря 2026 года в Chromium прошли два [сценария](../../../../tools/testing/store-service/boundaries.browser.spec.mjs) за 426,58 с. Пополнение проходило через Dummy. Сценарий недоступности GitHub в этом прогоне не запускался.

- `store.same-price-revision` проверяет две версии одного PDF за 5 ₽. Старое подтверждение до истечения срока вернуло HTTP 409. У покупателя осталось 10 ₽, оригинал был недоступен. После нового согласия в выписке одно списание 5 ₽, остаток 5 ₽. В чате один чек и один оригинал. В скачанном PDF есть метка исправленной версии, все 15 имён модулей из GitHub и ссылка на источник. Пометки «ПРЕДПРОСМОТР» нет.
- `store.payment` проверяет нехватку одной копейки, пополнение и оплату из двух вкладок. Подтверждения вернули 200 и 409. Списаны 5 ₽ один раз. Второй пользователь не видит заказ и чат. Обе ссылки на файл вернули пустые ответы с кодами 401 и 404 без имени файла.

Снимки и PDF сохранены локально в `.artifacts/240/work/revision-verified/`. В журнале серверов есть сообщения о задержке уведомлений и таймауте Consistency. Браузер получил сообщения, чек и файлы. Сценарии магазина сохраняют тестовые заказы и расчёты в локальной базе для сверки.

После исправления прошли 30 интеграционных проверок Ecommerce, 4 проверки кошелька и 9 проверок интерфейса. После уточнения имён импортов в `payment-currency.ts` прошли 27 сценарных проверок API. Эти запуски частично пересекаются с предыдущим аудитом. Проверки типов, ESLint и Prettier прошли по трём изменённым файлам TypeScript. Проверка связей прошла. В 194 исходных файлах изменений #240 нарушений имён импортов нет. Общая проверка SDK по репозиторию по-прежнему сообщает о 4 566 нарушениях. Аудит чтений SQL указывает на 145 мест в 36 неизменённых файлах. В этой ветке нет команды `check:record-attributes`.

#### Как сверить результаты

Материалы доступны локально в `.artifacts/240`. В `ISSUE-240-order-review.tsv` находится исходный аудит. В `ISSUE-240-order-implementation.tsv` каждое исходное объявление сопоставлено с заданием и файлом после переноса. Поскольку несколько объявлений могут вести в один файл, суммировать строки этой ведомости нельзя. В `ISSUE-240-order-verified.tsv` приведена одна строка на файл с хешем, результатом и журналом запуска. В `ISSUE-240-order-probes.tsv` указаны 25 внесённых в тестовый процесс ошибок и тесты, которые их обнаружили.

## Incident Log

<!-- incident-count: 9 -->

### Incident 1 — Cold browser run had inconsistent results

- **Occurrences**: 1
- **Stage**: Phase 1 - Buyer journeys in Chromium
- **Symptom**: The original suite passed one of four cases. Two actions timed out, registration returned 500 and the API also reported 503 responses.
- **Root Cause**: Redis requests exceeded the 250 ms budget during cold compilation. The evidence does not tie every failure to Redis. An exploratory browser shared that first server.
- **Fix**: Ran one browser command at a time with a 2 s Redis timeout and three threads each for Tokio and Rayon. Left application defaults unchanged.
- **Reusable Pattern**: Measure cold and warm runs separately and keep the original failure visible.
- **References**: `tools/testing/browser-servers.ts`, `tools/testing/authentication/session.mjs`.

### Incident 2 — A downloaded PNG appeared empty

- **Occurrences**: 1
- **Stage**: Phase 1 - Buyer journeys in Chromium
- **Symptom**: The download response returned zero bytes to the Playwright response reader.
- **Root Cause**: Under this Bun and Chromium driver combination, the download and response body readers gave different results even for a known PNG.
- **Fix**: Checked status and media type on the response. Opened the saved receipt in Chromium and compared the saved attachment byte for byte with the upload.
- **Reusable Pattern**: Verify the file that the visitor actually receives.
- **References**: `tools/testing/authentication/orders.mjs`, `tools/testing/authentication/publications.browser.spec.mjs`.

### Incident 3 — Private files had two denial responses

- **Occurrences**: 1
- **Stage**: Phase 1 - Buyer journeys in Chromium
- **Symptom**: The first publication test expected 404 for a guest and received 401.
- **Root Cause**: The file endpoint distinguishes an unauthenticated visitor from another signed-in reader.
- **Fix**: Checked the same URL with the same visitor before and after registration. Require an empty body and no download filename in both cases.
- **Reusable Pattern**: Distinguish the roles and keep a positive owner download in the same journey.
- **References**: `apps/api/specs/scenario/singlepagestartup/issue-502/backend-publications.scenario.spec.ts`, `tools/testing/authentication/publications.browser.spec.mjs`.

### Incident 4 — Subscription checkout left the product page

- **Occurrences**: 1
- **Stage**: Phase 1 - Buyer journeys in Chromium
- **Symptom**: The browser waited for a payment confirmation in the cart after a successful subscription checkout.
- **Root Cause**: The demo subscription redirects to the home page. The deposit offers an order link in the cart.
- **Fix**: Opened the order history after the redirect and checked the unique buyer comment, paid status and amount.
- **Reusable Pattern**: Verify fulfilment on the buyer’s order and the actual content after cancellation.
- **References**: `tools/testing/authentication/singlepage/steps.mjs`.

### Incident 5 — An old AI Chat page lacked a project chooser

- **Occurrences**: 1
- **Stage**: Phase 1 - Buyer journeys in Chromium
- **Symptom**: Visitors saw a footer and information about materials at /ru/ai-chat/projects.
- **Root Cause**: The local page still targets the old project creation widget. The component was retired in a956bca8f7 (#442).
- **Fix**: Kept the old page out of the acceptance criteria. Used the live navigation and the Social chat page to identify the current routes.
- **Reusable Pattern**: Check the installed content and migration instructions before adopting a historical journey.
- **References**: `tools/runtime/README.md`, `libs/modules/rbac/models/widget/frontend/component/src/lib/singlepage/variants.ts`.

### Incident 6 — A subscription amount appeared before its currency

- **Occurrences**: 1
- **Stage**: Phase 1 - Buyer journeys in Chromium
- **Symptom**: The reader first saw 12,5 in the price field. The initial assertion expected 12,5 V.
- **Root Cause**: The control can be visible while the currency is still loading.
- **Fix**: Wait for a price with a currency symbol, then compare the entire amount with the offer. Keep the currency selector and both cart totals in the comparison.
- **Reusable Pattern**: Use the final visible quote as the readiness signal. A wrong or absent currency must still fail.
- **References**: `tools/testing/authentication/singlepage/steps.mjs`.

### Incident 7 — Waiting for a second media request timed out

- **Occurrences**: 1
- **Stage**: Phase 1 - Buyer journeys in Chromium
- **Symptom**: The author’s file check timed out waiting for a GET after the article heading appeared.
- **Root Cause**: An image preview can load before the download action. Waiting for another response after that point depends on the timing of the preview.
- **Fix**: Read the download URL directly from Chromium and use the exact same URL in the other browser. Keep the file name and full byte comparison.
- **Reusable Pattern**: Check a download through the saved file. Avoid requiring a particular request count for preview and download.
- **References**: `tools/testing/authentication/publications.browser.spec.mjs`.

### Incident 8 — The store consultant returned 404

- **Occurrences**: 1
- **Stage**: Phase 1 - Buyer journeys in Chromium
- **Symptom**: A new visitor opened the consultant from the services catalogue and saw an error with a retry button.
- **Root Cause**: The primary store had no consultation link and lacked work_request_reserve_usd. An unlinked legacy funnel had neither a suitable worker nor a chat stage.
- **Fix**: Created a separate employee, a one-stage consultation and the reserve in the worktree database through the store services. The same browser action received a greeting and the service offer.
- **Reusable Pattern**: Check both the store link and the work funding requirements. Configure the local store through its owner and leave unrelated funnels intact.
- **References**: `libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/customer-work/index.ts:636-658`, `libs/modules/ecommerce/relations/stores-to-products/backend/app/api/src/lib/service/singlepage/quote/index.ts:91-118`.

### Incident 9 — Opening the consultant could time out

- **Occurrences**: 1
- **Stage**: Phase 1 - Buyer journeys in Chromium
- **Symptom**: One probe clicked the button immediately after a reload and the panel stayed closed. A second run timed out waiting for the other visitor’s conversation.
- **Root Cause**: The probe could act before browser session initialization. The cause of the second timeout remains uncertain.
- **Fix**: Wait for the session after reload and for the catalogue route when navigating. Finish the first visitor’s session before opening a clean browser context. Verify the offer after reload and its absence for the second visitor.
- **Reusable Pattern**: Keep the initial failure visible alongside repeated results. A timeout alone does not establish a product defect.
- **References**: `tools/testing/authentication/consultant.browser.spec.mjs`.

## Summary

### Changes Made

- Расширены сценарии входа и заказов. Добавлены проверки публикаций и подписок, консультанта по кнопкам и с запросом к GPT‑6.2 Sol High.
- Настроены отдельная копия базы, Redis, консультант тестового магазина и шаги Startup. Описание задачи GitHub, основная ветка и рабочий код приложений остались без изменений.
- Пересмотрены общие действия, выбор шагов, проверки чужих ссылок и очистка данных в транзакции. Проверены размещение файлов, форматирование и ESLint. Для трёх вспомогательных файлов TypeScript диагностика не выявила ошибок. Проверка импортов SDK в 26 файлах тестов не нашла нарушений. Общая команда `npm run check:sdk-imports` сообщает о 4 584 нарушениях вне изменённых путей.

### Pull Request

- [ ] PR created
- [ ] PR number assigned

### Final Status

- [ ] All phases completed
- [ ] All automated verification passed
- [ ] Issue marked as Done

**Last updated**: 2026-12-20T12:51:11Z
