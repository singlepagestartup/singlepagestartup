import type { IComponentProps } from "./interface";
import { EcommerceProductAdminV2List as ClientComponent } from "./ClientComponent";

export type { IProductAdminListProps } from "./interface";

export { Records, Select } from "./ClientComponent";

export function EcommerceProductAdminV2List(props: IComponentProps = {}) {
  return (
    <ClientComponent
      variant={props.variant}
      initialProduct={props.initialProduct}
    />
  );
}
