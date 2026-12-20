import type { ReactNode } from "react";
import type { IComponentPropsExtended, IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component<M extends { id: string }, V>(
  props: IComponentPropsExtended<M, V, IComponentProps<M, V>> & {
    onDelete?: (e: any) => void;
    children: ReactNode;
  },
) {
  return (
    <ClientComponent
      language={props.language}
      isServer={false}
      variant={props.variant}
      data={props.data}
      className={props.className}
      module={props.module}
      name={props.name}
      type={props.type}
      adminForm={props.adminForm}
      onDelete={props.onDelete}
    >
      {props.children}
    </ClientComponent>
  );
}
