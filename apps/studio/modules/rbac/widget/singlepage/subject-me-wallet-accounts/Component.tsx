import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      key={JSON.stringify([
        props.language,
        props.view,
        props.walletId,
        props.transactionId,
        props.empty,
        props.longValues,
        props.scenario,
        props.funded,
        props.company,
        props.storeId,
        props.role,
      ])}
      variant={props.variant}
      language={props.language}
      view={props.view}
      walletId={props.walletId}
      transactionId={props.transactionId}
      empty={props.empty}
      longValues={props.longValues}
      scenario={props.scenario}
      funded={props.funded}
      company={props.company}
      storeId={props.storeId}
      role={props.role}
      onNavigate={props.onNavigate}
      depositHref={props.depositHref}
      linkTarget={props.linkTarget}
    />
  );
}
