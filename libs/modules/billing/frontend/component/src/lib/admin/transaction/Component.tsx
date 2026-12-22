import type { IComponentProps } from "../interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(
  props: Pick<IComponentProps, "language" | "transactionHref">,
) {
  return (
    <ClientComponent
      language={props.language}
      transactionHref={props.transactionHref}
    />
  );
}
