import { WalletPage } from "../shared/WalletPage";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps = {}) {
  return (
    <WalletPage
      key={JSON.stringify([
        props.language,
        props.view,
        props.walletId,
        props.transactionId,
        props.empty,
        props.funded,
        props.longValues,
        props.state,
      ])}
      language={props.language}
      view={props.view}
      walletId={props.walletId}
      transactionId={props.transactionId}
      empty={props.empty}
      funded={props.funded}
      longValues={props.longValues}
      state={props.state}
    />
  );
}
