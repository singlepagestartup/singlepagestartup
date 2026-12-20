import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IThreadAgentSelectProps } from "./interface";

export { Select } from "./ClientComponent";

export function Component(props: IComponentProps) {
  return <ClientComponent variant={props.variant} onChange={props.onChange} />;
}
