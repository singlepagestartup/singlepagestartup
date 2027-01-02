import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      language={props.language}
      bank={props.bank}
      available={props.available}
      kind={props.kind}
      currency={props.currency}
      confirmationError={props.confirmationError}
      onComplete={props.onComplete}
      lostResponse={props.lostResponse}
      revokeAccess={props.revokeAccess}
    />
  );
}
