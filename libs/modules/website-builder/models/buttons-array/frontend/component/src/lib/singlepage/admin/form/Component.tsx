import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      buttonsArraysToButtons={props.buttonsArraysToButtons}
      widgetsToButtonsArrays={props.widgetsToButtonsArrays}
      slidesToButtonsArrays={props.slidesToButtonsArrays}
      featuresToButtonsArrays={props.featuresToButtonsArrays}
      variant={props.variant}
      id={props.id}
      data={props.data}
      className={props.className}
      language={props.language}
      isServer={props.isServer}
    />
  );
}
