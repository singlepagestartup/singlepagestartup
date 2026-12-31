import { WalletPage } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps = {}) {
  return (
    <WalletPage
      key={JSON.stringify([
        props.language,
        props.view,
        props.empty,
        props.funded,
        props.company,
        props.storeId,
        props.role,
        props.longValues,
        props.state,
      ])}
      language={props.language}
      view={props.view}
      empty={props.empty}
      funded={props.funded}
      company={props.company}
      storeId={props.storeId}
      role={props.role}
      longValues={props.longValues}
      state={props.state}
    />
  );
}
