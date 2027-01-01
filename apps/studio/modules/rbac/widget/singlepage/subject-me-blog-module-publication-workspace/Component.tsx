import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      key={props.language}
      articleId={props.articleId}
      accessState={props.accessState}
      settingsHref={props.settingsHref}
      saveError={props.saveError}
      variant={props.variant}
      empty={props.empty}
      create={props.create}
      language={props.language}
    />
  );
}
