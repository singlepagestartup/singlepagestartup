import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";
import { Provider } from "@sps/ecommerce/models/attribute/sdk/client";

export function Component(props: IComponentPropsExtended) {
  return (
    <Provider>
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
        attributeKeysToAttributes={props.attributeKeysToAttributes}
        productsToAttributes={props.productsToAttributes}
        storesToAttributes={props.storesToAttributes}
        attributesToBillingModuleCurrencies={
          props.attributesToBillingModuleCurrencies
        }
      />
    </Provider>
  );
}
