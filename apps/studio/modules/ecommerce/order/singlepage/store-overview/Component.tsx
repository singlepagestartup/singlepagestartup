import { Component as CrmModuleTask } from "../../../../crm/task";
import { variant, type IComponentProps } from "./interface";
import { WorkspaceNotice } from "../../../../shared/record-table";
import { ShoppingBag } from "lucide-react";
import { settingsFormStyles as styles } from "@sps/shared-ui-shadcn/form/styles";
import { OrderTable } from "./OrderTable";
import { OrderStatus } from "./OrderStatus";
import { OrderBilling } from "./OrderBilling";
import { StoreChat } from "../../../store/shared/StoreChat";
const columns = "grid min-w-0 items-start gap-5 lg:grid-cols-2";

export function Component({ data, id, en, navigate, update }: IComponentProps) {
  const orders = data.orders;
  const order = id ? orders.find((item) => item.id === id) : orders[0];
  if (!order)
    return (
      <div
        data-module="ecommerce"
        data-model="order"
        data-variant={variant}
        data-ds-block="ecommerce.order.store-overview"
      >
        <WorkspaceNotice
          icon={ShoppingBag}
          role="alert"
          title={en ? "Order not found." : "Заказ не найден."}
          action={{
            label: en ? "All orders" : "Все заказы",
            onClick: () => navigate("orders"),
          }}
        />
      </div>
    );
  const tasks = data.crm.tasks.filter((item) => item.order?.id === order.id);

  return (
    <div
      data-module="ecommerce"
      data-model="order"
      data-variant={variant}
      data-ds-block="ecommerce.order.store-overview"
      data-id={order.id}
      className="grid min-w-0 gap-5"
    >
      <section
        className={
          styles.panel + " grid min-w-0 gap-5 [overflow-wrap:anywhere]"
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className={styles.title}>
            {en ? "Order" : "Заказ"} №{order.id}
          </h2>
          <OrderStatus
            key={order.id}
            order={order}
            data={data}
            en={en}
            update={update}
          />
        </div>
        <dl className="grid min-w-0 gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">
              {en ? "Order date" : "Дата заказа"}
            </dt>
            <dd className="mt-1 font-medium">
              {new Date(order.date).toLocaleDateString(en ? "en-GB" : "ru-RU", {
                timeZone: "UTC",
                dateStyle: "medium",
              })}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">
              {en ? "Customer" : "Клиент"}
            </dt>
            <dd className="mt-1">
              <button
                type="button"
                className={styles.plain}
                onClick={() => navigate("customerDetail", order.customer)}
              >
                {order.customer}
              </button>
            </dd>
          </div>
        </dl>
        <OrderTable
          en={en}
          items={order.items}
          navigate={navigate}
          payment={order.payment}
        />
      </section>
      <div className={columns}>
        <div className="grid min-w-0 gap-5">
          <OrderBilling order={order} en={en} />
          <CrmModuleTask
            variant="store-list"
            en={en}
            tasks={tasks}
            source="order"
            onSelect={(id) => navigate("taskDetail", id)}
          />
        </div>
        <StoreChat
          key={order.id}
          kind="order"
          recordId={order.id}
          name={order.customer}
          data={data}
          en={en}
          update={update}
        />
      </div>
    </div>
  );
}
