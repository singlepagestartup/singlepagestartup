import { lazy, Suspense } from "react";
import { Skeleton } from "./Skeleton";
import type { IComponentPropsExtended } from "./interface";

const CopyRequest = lazy(() =>
  import("./CopyRequest").then(({ Component }) => ({ default: Component })),
);

export function Component(props: IComponentPropsExtended) {
  return (
    <Suspense fallback={<Skeleton />}>
      <CopyRequest {...props} />
    </Suspense>
  );
}
