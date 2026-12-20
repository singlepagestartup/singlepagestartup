import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      formsToSteps={props.formsToSteps}
      widgetsToForms={props.widgetsToForms}
      formsToInputs={props.formsToInputs}
      formsToRequests={props.formsToRequests}
      variant={props.variant}
      id={props.id}
      data={props.data}
      className={props.className}
      language={props.language}
      isServer={props.isServer}
    />
  );
}
