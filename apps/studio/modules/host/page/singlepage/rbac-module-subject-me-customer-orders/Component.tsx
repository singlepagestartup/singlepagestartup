import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component({
  language,
  view,
  state,
  empty,
  longValues,
}: IComponentProps = {}) {
  return (
    <ClientComponent
      key={view}
      view={view}
      language={language}
      state={state}
      empty={empty}
      longValues={longValues}
    />
  );
}
