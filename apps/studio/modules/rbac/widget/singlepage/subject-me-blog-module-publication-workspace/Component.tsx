import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      key={[props.language, props.state, props.accessState].join("-")}
      articleId={props.articleId}
      state={props.state}
      accessState={props.accessState}
      signInHref={props.signInHref}
      settingsHref={props.settingsHref}
      saveError={props.saveError}
      variant={props.variant}
      empty={props.empty}
      create={props.create}
      language={props.language}
    />
  );
}
