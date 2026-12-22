import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      language={props.language}
      className={props.className}
      variant={props.variant}
      data={props.data}
      id={props.id}
      title={props.title}
      module={props.module}
      name={props.name}
      type={props.type}
      status={props.status}
      form={props.form}
      panelDepth={props.panelDepth}
      isTop={props.isTop}
      standaloneRelationSections={props.standaloneRelationSections}
      relationSections={props.relationSections}
      formSections={props.formSections}
      footerStatus={props.footerStatus}
      saveLabel={props.saveLabel}
      pendingLabel={props.pendingLabel}
      children={props.children}
      isServer={false}
      onSubmit={props.onSubmit}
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
    />
  );
}
