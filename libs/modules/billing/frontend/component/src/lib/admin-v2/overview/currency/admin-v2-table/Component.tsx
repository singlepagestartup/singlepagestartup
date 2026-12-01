import { Component as ClientComponent } from "./ClientComponent";
import { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      isServer={props.isServer}
      url={props.url}
      language={props.language}
      renderCurrencySources={props.renderCurrencySources}
      variant={props.variant}
    />
  );
}
