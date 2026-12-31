import { StoreRows } from "./StoreRows";
import { price, storeOrders, type IStoreProps } from "./store";

export function StoreOrderStatus({
  state,
  en,
}: {
  state: string;
  en: boolean;
}) {
  const awaiting = state === "Ожидает оплаты";
  const label = en
    ? awaiting
      ? "Awaiting payment"
      : state === "Черновик"
        ? "Draft"
        : state
    : state;
  return (
    <span
      className={
        "inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-start text-xs font-medium " +
        (awaiting
          ? "bg-amber-100 text-amber-950"
          : "bg-muted text-muted-foreground")
      }
    >
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />
      {label}
    </span>
  );
}

export function StoreOrderRows({
  data,
  en,
  navigate,
  customer,
  productId,
}: Pick<IStoreProps, "data" | "en" | "navigate"> & {
  customer?: string;
  productId?: string;
}) {
  const orders = storeOrders(data.crm).filter((order) => {
    if (customer) return order.task.customer === customer;
    if (productId) return data.orderLines[order.id]?.id === productId;
    return true;
  });
  const title = customer
    ? en
      ? "Customer orders"
      : "Заказы клиента"
    : productId
      ? en
        ? "Orders with this product"
        : "Заказы с этим товаром"
      : en
        ? "Orders"
        : "Заказы";
  return (
    <StoreRows
      en={en}
      title={title}
      record={{ module: "ecommerce", model: "order" }}
      label={en ? "Order" : "Заказ"}
      valueLabel={en ? "Status" : "Статус"}
      amountLabel={
        customer
          ? en
            ? "Total"
            : "Стоимость"
          : productId
            ? en
              ? "Quantity"
              : "Количество"
            : undefined
      }
      placeholder={
        productId
          ? undefined
          : en
            ? "Search by order number"
            : "Поиск по номеру заказа"
      }
      empty={en ? "No orders yet." : "Заказов пока нет."}
      rows={orders.map((order) => {
        const line = data.orderLines[order.id];
        return {
          id: order.id,
          title: (en ? "Order" : "Заказ") + " №" + order.id,
          hint: customer ? order.title + " × 1" : order.task.customer,
          date: order.task.history[0]?.at ?? order.task.updatedAt,
          value: <StoreOrderStatus state={order.state} en={en} />,
          amount: customer
            ? line
              ? price(line.price)
              : "—"
            : productId
              ? "1"
              : undefined,
          open: () => navigate("orderDetail", order.id),
        };
      })}
    />
  );
}
