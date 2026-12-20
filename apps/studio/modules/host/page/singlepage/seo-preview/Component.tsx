import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      templates={props.templates}
      values={props.values}
      url={props.url}
      language={props.language}
      fallbackImage={props.fallbackImage}
      hidden={props.hidden}
    />
  );
}
