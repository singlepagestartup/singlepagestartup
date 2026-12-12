"use client";

import { lazy, Suspense } from "react";
import { Component as Skeleton } from "@sps/shared-frontend-components/singlepage/skeletons/default";
import type { IComponentPropsExtended } from "../../interface";

const EthereumVirtualMachineCreate = lazy(() =>
  import("./ClientComponent").then(({ Component }) => ({ default: Component })),
);

export function Component(props: IComponentPropsExtended) {
  return (
    <Suspense fallback={<Skeleton />}>
      <EthereumVirtualMachineCreate {...props} />
    </Suspense>
  );
}
