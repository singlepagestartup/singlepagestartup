"use client";

import { Component as Wallet } from "@sps/billing/models/wallet/frontend/component";
import type { IComponentProps } from "../interface";

export function Component({
  language,
  walletHref,
}: Pick<IComponentProps, "language" | "walletHref">) {
  return (
    <Wallet
      language={language}
      isServer={false}
      variant="admin-v2-table"
      walletHref={walletHref}
    />
  );
}
