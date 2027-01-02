import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      language={props.language}
      cart={props.cart}
      empty={props.empty}
      unavailable={props.unavailable}
      longValues={props.longValues}
      allowedProviders={props.allowedProviders}
      walletHref={props.walletHref ?? "/rbac/subjects/money"}
      linkTarget={props.linkTarget ?? "_self"}
    />
  );
}
