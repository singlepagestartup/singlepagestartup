import type { ITokensProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { ITokensProps } from "./interface";

export function Component(props: ITokensProps = {}) {
  return <ClientComponent variant={props.variant} copy={props.copy} />;
}
