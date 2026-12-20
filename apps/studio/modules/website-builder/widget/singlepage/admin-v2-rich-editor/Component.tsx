import type { IComponentProps } from "./interface";
import { WebsiteBuilderAdminV2RichEditor as ClientComponent } from "./ClientComponent";

export type { IComponentVariantProps } from "./interface";

export function WebsiteBuilderAdminV2RichEditor(props: IComponentProps = {}) {
  return <ClientComponent variant={props.variant} />;
}
