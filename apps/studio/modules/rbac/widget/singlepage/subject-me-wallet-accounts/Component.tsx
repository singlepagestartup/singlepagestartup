import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      key={JSON.stringify([
        props.language,
        props.view,
        props.empty,
        props.longValues,
        props.scenario,
        props.company,
        props.storeId,
        props.role,
      ])}
      variant={props.variant}
      language={props.language}
      view={props.view}
      empty={props.empty}
      longValues={props.longValues}
      scenario={props.scenario}
      company={props.company}
      storeId={props.storeId}
      role={props.role}
      onNavigate={props.onNavigate}
      depositHref={props.depositHref}
      linkTarget={props.linkTarget}
    />
  );
}
