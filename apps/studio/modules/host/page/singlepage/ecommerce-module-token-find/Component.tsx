import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component({
  language,
  state,
  multipleOffers,
  empty,
  longValues,
  unavailable,
}: IComponentProps = {}) {
  return (
    <ClientComponent
      key={JSON.stringify([
        language,
        state,
        multipleOffers,
        empty,
        longValues,
        unavailable,
      ])}
      language={language}
      state={state}
      multipleOffers={multipleOffers}
      empty={empty}
      longValues={longValues}
      unavailable={unavailable}
    />
  );
}
