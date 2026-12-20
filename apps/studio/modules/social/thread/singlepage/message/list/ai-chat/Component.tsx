import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IThreadMessageListProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent variant={props.variant} className={props.className} />
  );
}
