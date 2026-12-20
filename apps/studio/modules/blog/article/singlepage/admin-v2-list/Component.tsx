import type { IComponentProps } from "./interface";
import { BlogArticleAdminV2List as ClientComponent } from "./ClientComponent";

export type { IComponentVariantProps } from "./interface";

export { RecordForm, Records, Select } from "./ClientComponent";

export function BlogArticleAdminV2List(props: IComponentProps = {}) {
  return <ClientComponent variant={props.variant} />;
}
