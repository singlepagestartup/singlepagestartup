import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      key={props.language}
      onDelete={props.onDelete}
      saveError={props.saveError}
      variant={props.variant}
      empty={props.empty}
      author={props.author}
      initial={props.initial}
      photos={props.photos}
      products={props.products}
      onSave={props.onSave}
      language={props.language}
    />
  );
}
