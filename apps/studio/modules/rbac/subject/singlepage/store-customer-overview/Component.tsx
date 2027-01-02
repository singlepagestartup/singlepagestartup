import { variant, type IComponentProps } from "./interface";
import { WorkspaceNotice } from "../../../../shared/record-table";
import { ContactRound } from "lucide-react";
import { settingsFormStyles as styles } from "@sps/shared-ui-shadcn/form/styles";
import { Component as EcommerceModuleOrder } from "../../../../ecommerce/order";
export function Component({ data, id, en, navigate }: IComponentProps) {
  const orders = data.orders;
  const customers = [...new Set(orders.map((order) => order.customer))];
  const customer = id ?? customers[0];
  if (!customers.includes(customer))
    return (
      <div
        data-module="rbac"
        data-model="subject"
        data-variant={variant}
        data-ds-block="rbac.subject.store-customer-overview"
      >
        <WorkspaceNotice
          icon={ContactRound}
          role="alert"
          title={en ? "Customer not found." : "Клиент не найден."}
          action={{
            label: en ? "Customers" : "Клиенты",
            onClick: () => navigate("customers"),
          }}
        />
      </div>
    );

  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-variant={variant}
      data-ds-block="rbac.subject.store-customer-overview"
      data-id={customer}
      className="grid min-w-0 gap-5"
    >
      <div className={styles.panel + " grid gap-3"}>
        <h2 className={styles.title}>{customer}</h2>
      </div>
      <EcommerceModuleOrder
        variant="store-list"
        data={data}
        en={en}
        navigate={navigate}
        customer={customer}
      />
    </div>
  );
}
