import type { IComponentProps } from "./interface";
import { EcommerceAttributeAdminV2SelectInput as ClientComponent } from "./ClientComponent";

export type { IAttributeSelectProps } from "./interface";

export { Select } from "./ClientComponent";

export function EcommerceAttributeAdminV2SelectInput(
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
