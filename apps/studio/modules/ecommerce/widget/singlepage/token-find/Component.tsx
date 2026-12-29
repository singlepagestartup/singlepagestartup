import type { IComponentProps } from "./interface";
import { Component as DepositPreview } from "./ClientComponent";

export function Component({
  walletHref = "/rbac/subjects/billing-module/wallets",
  linkTarget = "_self",
}: IComponentProps = {}) {
  return <DepositPreview walletHref={walletHref} linkTarget={linkTarget} />;
}
