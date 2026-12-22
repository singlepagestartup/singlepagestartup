import type { IComponentProps } from "../interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(
  props: Pick<IComponentProps, "language" | "walletHref">,
) {
  return (
    <ClientComponent language={props.language} walletHref={props.walletHref} />
  );
}
