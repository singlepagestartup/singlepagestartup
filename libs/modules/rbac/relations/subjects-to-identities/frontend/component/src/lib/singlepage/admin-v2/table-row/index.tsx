import { ErrorBoundary } from "@sps/ui-adapter";
import { Suspense } from "react";
import { Provider } from "@sps/rbac/relations/subjects-to-identities/sdk/client";
import { Component as Error } from "@sps/shared-frontend-components/singlepage/admin-v2/table-row/Error";
import { Component as Skeleton } from "@sps/shared-frontend-components/singlepage/admin-v2/table-row/Skeleton";
import { Component as Client } from "./client";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ErrorBoundary fallback={<Error />}>
      <Suspense fallback={<Skeleton />}>
        <Provider>
          <Client {...props} />
        </Provider>
      </Suspense>
    </ErrorBoundary>
  );
}
