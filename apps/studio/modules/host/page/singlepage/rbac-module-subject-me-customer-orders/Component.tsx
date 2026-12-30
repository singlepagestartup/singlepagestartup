import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component({
  language,
  state,
  empty,
  longValues,
}: IComponentProps = {}) {
  return (
    <ClientComponent
      language={language}
      state={state}
      empty={empty}
      longValues={longValues}
    />
  );
}
