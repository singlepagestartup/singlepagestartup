import type { IComponentProps } from "./interface";
import { EcommerceAttributeAdminV2Form as ClientComponent } from "./ClientComponent";

export type { IAttributeAdminFormProps } from "./interface";

export { RecordForm, Select } from "./ClientComponent";

export function EcommerceAttributeAdminV2Form(props: IComponentProps = {}) {
  return (
    <ClientComponent
      variant={props.variant}
      embedded={props.embedded}
      attribute={props.attribute}
      onSave={props.onSave}
    />
  );
}
