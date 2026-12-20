import type { IComponentProps } from "../interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(
  props: Pick<IComponentProps, "language" | "executionHref">,
) {
  return (
    <ClientComponent
      language={props.language}
      executionHref={props.executionHref}
    />
  );
}
