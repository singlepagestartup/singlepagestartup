import { variant, type IComponentProps } from "./interface";
import { ContactRound } from "lucide-react";
import { StoreRows } from "../../../../shared/record-table/StoreRows";
export function Component({ data, en, navigate }: IComponentProps) {
  const orders = data.orders;
  const customers = [...new Set(orders.map((order) => order.customer))];
  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-variant={variant}
      data-ds-block="rbac.subject.store-customer-list"
      className="min-w-0"
    >
      <StoreRows
        record={{ variant, module: "rbac", model: "subject" }}
        icon={ContactRound}
        en={en}
        title={en ? "Customers" : "Клиенты"}
        label={en ? "Customer" : "Клиент"}
        valueLabel={en ? "Orders" : "Заказы"}
        placeholder={
          en ? "Name or profile slug" : "Поиск по имени или адресу профиля"
        }
        empty={en ? "No customers yet." : "В магазине пока нет клиентов."}
        rows={customers.map((name) => ({
          id: name,
          title: name,
          value: orders.filter((order) => order.customer === name).length,
          open: () => navigate("customerDetail", name),
        }))}
      />
    </div>
  );
}
