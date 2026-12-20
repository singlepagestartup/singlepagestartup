import type { IComponentProps } from "./interface";
import { EcommerceCartFlowDefault as ClientComponent } from "./ClientComponent";

export type { IComponentVariantProps } from "./interface";

export function EcommerceCartFlowDefault(props: IComponentProps = {}) {
  return <ClientComponent variant={props.variant} />;
}
