import { Component as ClientComponent } from "./ClientComponent";
import { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      language={props.language}
      isServer={props.isServer}
      url={props.url}
      variant={props.variant}
      renderArticlePrivateFiles={props.renderArticlePrivateFiles}
      renderArticlePrivateWidgets={props.renderArticlePrivateWidgets}
    />
  );
}
