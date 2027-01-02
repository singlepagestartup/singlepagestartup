import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";
export type { ISubjectOrderListProps } from "./interface";
export function Component({
  empty,
  language,
  orderHrefs,
}: IComponentProps = {}) {
  return (
    <ClientComponent
      language={language}
      empty={empty}
      orderHrefs={orderHrefs}
    />
  );
}
