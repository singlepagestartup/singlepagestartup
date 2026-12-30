import { Specimen } from "../primitives";
import { AccountChoice } from "./AccountChoice";
import { CompanyHeader } from "./CompanyHeader";
import { OrderTable } from "./OrderTable";
import { PublicationCollection } from "./PublicationCollection";

export default function WorkPages() {
  return (
    <div className="grid min-w-0 gap-6">
      <Specimen
        inline
        id="page-header"
        title="Шапка рабочей страницы"
        description="Главное действие в пустом списке — создать компанию."
      >
        <CompanyHeader />
      </Specimen>
      <Specimen
        inline
        id="record-cards"
        title="Карточки и строки списка"
        description="Заголовок и краткое описание помогают выбрать публикацию. Рубрика и статус остаются на втором плане."
      >
        <PublicationCollection />
      </Specimen>
      <Specimen
        inline
        id="balance-card"
        title="Карточка баланса и выбор счёта"
        description="Сумма и валюта читаются вместе. Выберите другой счёт мышью или клавишами со стрелками."
      >
        <AccountChoice />
      </Specimen>
      <Specimen
        inline
        id="amount-table"
        title="Таблица заказов и сумм"
        description="Сравните количество товаров и отсортируйте заказы по сумме."
      >
        <OrderTable />
      </Specimen>
    </div>
  );
}
