import type { IComponentProps } from "./interface";
import { EcommerceProductAdminV2Form as ClientComponent } from "./ClientComponent";

export type { IProductAdminFormProps } from "./interface";

export { RecordForm, Select } from "./ClientComponent";

export function EcommerceProductAdminV2Form(props: IComponentProps = {}) {
  return (
    <ClientComponent
      variant={props.variant}
      embedded={props.embedded}
      onSave={props.onSave}
      product={props.product}
      attributes={props.attributes}
    />
  );
}
