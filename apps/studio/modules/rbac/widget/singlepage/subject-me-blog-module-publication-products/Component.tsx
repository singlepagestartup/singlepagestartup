import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      empty={props.empty}
      author={props.author}
      items={props.items}
      onCreate={props.onCreate}
      onBack={props.onBack}
      language={props.language}
    />
  );
}
