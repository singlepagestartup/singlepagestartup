"use client";

import { lazy } from "react";
import type { IComponentProps } from "./interface";

const WalletProvider = lazy(() =>
  import("@sps/shared-frontend-client-web3").then(
    ({ ethereumVirtualMachine }) => ({
      default: ethereumVirtualMachine.WalletProvider,
    }),
  ),
);

export function Provider(props: IComponentProps) {
  return (
    <div data-module="rbac" data-variant="provider">
      <WalletProvider persistQueryClient>{props.children}</WalletProvider>
    </div>
  );
}
