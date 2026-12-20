import { Catalog } from "./Catalog";
import type { IComponentPropsExtended } from "./interface";
export function Component(props: IComponentPropsExtended) {
  return (
    <Catalog
      isServer={false}
      variant={props.variant}
      data={props.data}
      language={props.language}
      ecommerceModuleStoreId={props.ecommerceModuleStoreId}
      subjectId={props.subjectId}
    />
  );
}
