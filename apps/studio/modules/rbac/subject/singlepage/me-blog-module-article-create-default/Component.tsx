import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      signedIn={props.signedIn}
      pending={props.pending}
      error={props.error}
      rejected={props.rejected}
      onEditDraft={props.onEditDraft}
    />
  );
}
