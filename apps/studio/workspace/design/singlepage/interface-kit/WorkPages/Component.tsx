import { Specimen } from "../primitives";
import { AccountChoice } from "./AccountChoice";
import { CompanyHeader } from "./CompanyHeader";
import { OrderTable } from "./OrderTable";
import { PublicationCollection } from "./PublicationCollection";

export default function WorkPages() {
  return (
    <div className="grid min-w-0 gap-6">
      <Specimen
        id="page-header"
        title="Шапка рабочей страницы"
        description="Заголовок отвечает на вопрос «Где я?», кнопка рядом с ним — «Что можно сделать?». Создайте компанию в примере и посмотрите, как меняется главное действие."
        states={[
          "первый вход",
          "создание",
          "ошибка ввода",
          "заполненный список",
        ]}
        usage="На странице один H1. В примере внутри гайда его место занимает заголовок вложенного раздела. На узком экране кнопка переходит под название. При вводе данных действие переходит к форме."
        recipe="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8 · flex flex-col gap-6 · text-3xl font-semibold leading-9"
      >
        <CompanyHeader />
      </Specimen>
      <Specimen
        id="record-cards"
        title="Карточки и строки списка"
        description="Карточка даёт место для описания. Строка помогает быстрее найти знакомое название. Переключите вид и проверьте, как сохраняются запрос и раскрытая запись."
        states={[
          "сетка",
          "список",
          "раскрытая запись",
          "нет совпадений",
          "загрузка",
          "ошибка",
          "повтор",
        ]}
        usage="Начинайте с названия и статуса. В сетке карточки одной строки равны по высоте, действия выровнены снизу. В списке одна поверхность объединяет записи. Если поиск не дал результатов, оставьте запрос и покажите сброс."
        recipe="grid gap-4 · rounded-2xl border p-5 · flex flex-col gap-4 · mt-auto · divide-y · text-sm leading-[22px]"
      >
        <PublicationCollection />
      </Specimen>
      <Specimen
        id="balance-card"
        title="Карточка баланса и выбор счёта"
        description="Крупным кеглем выделена доступная сумма. Валюта относится к числу, подпись счёта уточняет его владельца. Выберите другой счёт мышью или стрелками."
        states={["доступен", "выбран", "нулевой остаток", "фокус"]}
        usage="Объедините взаимоисключающие варианты в радиогруппу. Покажите выбор отметкой и текстом. Суммы в разных валютах остаются на своих счетах."
        recipe="rounded-2xl border p-5 · min-h-11 · text-2xl font-semibold leading-7 tabular-nums · text-xs leading-4"
      >
        <AccountChoice />
      </Specimen>
      <Specimen
        id="amount-table"
        title="Таблица заказов и сумм"
        description="Отсортируйте заказы по сумме. Нажмите на строку, чтобы увидеть количество товаров. На телефоне дата и статус переходят под номер заказа."
        states={[
          "сортировка по сумме",
          "детали заказа",
          "короткая строка",
          "длинная сумма",
          "мобильный список",
        ]}
        usage="Выравнивайте заголовок и числа по одному краю. Номер и название первого товара помогают найти покупку. Количество доступно в подробностях. Для больших матриц с важными связями между колонками используйте прокрутку внутри таблицы из раздела «Отображение данных»."
        recipe="w-full border-collapse text-sm leading-5 · px-5 py-4 · text-end tabular-nums · @container · @[42rem]:table"
      >
        <OrderTable />
      </Specimen>
    </div>
  );
}
