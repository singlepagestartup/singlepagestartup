import { Component as ClientComponent } from "./ClientComponent";
import { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      language={props.language}
      variant={props.variant}
      isServer={props.isServer}
      data={props.data}
      renderArticlePrivateFiles={props.renderArticlePrivateFiles}
    />
  );
}
