import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { ISupportInputProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      id={props.id}
      name={props.name}
      label={props.label}
      placeholder={props.placeholder}
      value={props.value}
      error={props.error}
      options={props.options}
      onChange={props.onChange}
    />
  );
}
