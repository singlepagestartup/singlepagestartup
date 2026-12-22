import type { IComponentProps } from "./interface";
import { EcommerceProductAdminV2SelectInput as ClientComponent } from "./ClientComponent";

export type { IProductSelectProps } from "./interface";

export { Select } from "./ClientComponent";

export function EcommerceProductAdminV2SelectInput(
  props: IComponentProps = {},
) {
  return (
    <ClientComponent
      variant={props.variant}
      disabled={props.disabled}
      value={props.value}
      onValueChange={props.onValueChange}
      records={props.records}
    />
  );
}
