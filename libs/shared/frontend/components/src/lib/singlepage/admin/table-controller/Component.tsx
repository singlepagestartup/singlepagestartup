import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export type { IComponentProps } from "./interface";

export function Component<M extends { id?: string }>(
  props: IComponentProps<M>,
) {
  return (
    <ClientComponent<M>
      language={props.language}
      searchField={props.searchField}
      searchableFields={props.searchableFields}
      baseSearchableFields={props.baseSearchableFields}
      baseCount={props.baseCount}
      adminForm={props.adminForm}
      module={props.module}
      name={props.name}
      variant={props.variant}
      type={props.type}
    >
      {props.children}
    </ClientComponent>
  );
}
