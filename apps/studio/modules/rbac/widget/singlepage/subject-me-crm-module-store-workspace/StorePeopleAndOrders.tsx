import { Component as EcommerceModuleOrder } from "../../../../ecommerce/order";
import { Component as Subject } from "../../../subject";
import type { IStoreProps } from "../../../../ecommerce/store/shared/store";
export function StorePeopleAndOrders(props: IStoreProps) {
  switch (props.page) {
    case "orderDetail":
      return <EcommerceModuleOrder {...props} variant="store-overview" />;
    case "orders":
      return <EcommerceModuleOrder {...props} variant="store-list" />;
    case "employeeCreate":
    case "employeeEdit":
      return (
        <Subject
          {...props}
          variant="store-employee-form"
          original={
            props.page === "employeeEdit"
              ? (props.data.crm.people.find(
                  (person) => person.id === props.id,
                ) ?? props.data.crm.people[0])
              : undefined
          }
        />
      );
    case "employeeDetail":
      return <Subject {...props} variant="store-employee-overview" />;
    case "employees":
      return <Subject {...props} variant="store-employee-list" />;
    case "customerDetail":
      return <Subject {...props} variant="store-customer-overview" />;
    case "customers":
      return <Subject {...props} variant="store-customer-list" />;
  }
  return null;
}
