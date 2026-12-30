import type { IComponentProps } from "./interface";
import { Component as DepositPreview } from "./ClientComponent";

export function Component({
  walletHref = "/rbac/subjects/billing-module/wallets",
  linkTarget = "_self",
  cart,
  language,
  empty,
  longValues,
  unavailable,
}: IComponentProps = {}) {
  return (
    <DepositPreview
      key={JSON.stringify([language, empty, longValues, unavailable])}
      cart={cart}
      language={language}
      empty={empty}
      longValues={longValues}
      unavailable={unavailable}
      walletHref={walletHref}
      linkTarget={linkTarget}
    />
  );
}
