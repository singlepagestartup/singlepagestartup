import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component({
  language,
  orderId,
  view,
  state,
  empty,
  longValues,
}: IComponentProps = {}) {
  return (
    <ClientComponent
      key={orderId ?? view}
      orderId={orderId}
      view={view}
      language={language}
      state={state}
      empty={empty}
      longValues={longValues}
    />
  );
}
