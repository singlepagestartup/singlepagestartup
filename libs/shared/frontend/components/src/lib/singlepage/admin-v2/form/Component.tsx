import { IComponentProps, IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component<M extends { id: string }, V>(
  props: IComponentPropsExtended<M, V, IComponentProps<M, V>>,
) {
  return (
    <ClientComponent
      language={props.language}
      isServer={false}
      variant={props.variant}
      data={props.data}
      className={props.className}
      id={props.id}
      title={props.title}
      module={props.module}
      name={props.name}
      type={props.type}
      form={props.form}
      onSubmit={props.onSubmit}
      status={props.status}
      panelDepth={props.panelDepth}
      isTop={props.isTop}
      relationSections={props.relationSections}
      standaloneRelationSections={props.standaloneRelationSections}
      formSections={props.formSections}
      footerStatus={props.footerStatus}
      saveLabel={props.saveLabel}
      pendingLabel={props.pendingLabel}
    >
      {props.children}
    </ClientComponent>
  );
}
