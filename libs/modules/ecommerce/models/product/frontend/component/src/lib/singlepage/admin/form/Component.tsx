import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      productsToAttributes={props.productsToAttributes}
      productsToFileStorageModuleWidgets={
        props.productsToFileStorageModuleWidgets
      }
      productsToWebsiteBuilderModuleWidgets={
        props.productsToWebsiteBuilderModuleWidgets
      }
      ordersToProducts={props.ordersToProducts}
      categoriesToProducts={props.categoriesToProducts}
      storesToProducts={props.storesToProducts}
      widgetsToProducts={props.widgetsToProducts}
      variant={props.variant}
      id={props.id}
      data={props.data}
      className={props.className}
      language={props.language}
      isServer={props.isServer}
    />
  );
}
