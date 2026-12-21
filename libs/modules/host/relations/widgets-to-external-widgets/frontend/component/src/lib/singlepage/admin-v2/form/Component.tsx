import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      language={props.language}
      isServer={props.isServer}
      variant={props.variant}
      data={props.data}
      className={props.className}
      title={props.title}
      relationSections={props.relationSections}
      standaloneRelationSections={props.standaloneRelationSections}
      formSections={props.formSections}
      footerStatus={props.footerStatus}
      saveLabel={props.saveLabel}
      pendingLabel={props.pendingLabel}
    />
  );
}
