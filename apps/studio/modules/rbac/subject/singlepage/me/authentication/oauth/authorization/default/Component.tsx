import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IOAuthAuthorizationProps } from "./interface";

export function Component(props: IComponentProps = {}) {
  return (
    <ClientComponent
      language={props.language}
      onCancel={props.onCancel}
      variant={props.variant}
      onSuccess={props.onSuccess}
      initialState={props.initialState}
      providerName={props.providerName}
      accountEmail={props.accountEmail}
    />
  );
}
