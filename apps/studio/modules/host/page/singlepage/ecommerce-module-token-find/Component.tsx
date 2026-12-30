import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component({
  language,
  state,
  empty,
  longValues,
  unavailable,
}: IComponentProps = {}) {
  return (
    <ClientComponent
      key={JSON.stringify([language, state, empty, longValues, unavailable])}
      language={language}
      state={state}
      empty={empty}
      longValues={longValues}
      unavailable={unavailable}
    />
  );
}
