import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      en={props.en}
      data={props.data}
      companies={props.companies}
      primaryId={props.primaryId}
      onSave={props.onSave}
      onCancel={props.onCancel}
    />
  );
}
