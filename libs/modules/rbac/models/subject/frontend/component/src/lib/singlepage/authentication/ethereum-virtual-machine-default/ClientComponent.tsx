"use client";

import { lazy } from "react";
import type { IComponentPropsExtended } from "./interface";

const WalletAuthentication = lazy(() =>
  import("./WalletAuthentication").then(({ Component }) => ({
    default: Component,
  })),
);

export function Component(props: IComponentPropsExtended) {
  return <WalletAuthentication {...props} />;
}
