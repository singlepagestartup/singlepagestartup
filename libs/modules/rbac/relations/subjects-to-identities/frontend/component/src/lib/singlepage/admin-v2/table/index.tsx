import { ErrorBoundary } from "@sps/ui-adapter";
import { Suspense } from "react";
import { Provider } from "@sps/rbac/relations/subjects-to-identities/sdk/client";
import { Component as Error } from "@sps/shared-frontend-components/singlepage/admin-v2/table/Error";
import { Component as Skeleton } from "@sps/shared-frontend-components/singlepage/admin-v2/table/Skeleton";
import { Component as Client } from "./client";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ErrorBoundary fallback={<Error />}>
      <Suspense fallback={<Skeleton />}>
        <Provider>
          <Client
            language={props.language}
            isServer={false}
            variant={props.variant}
            className={props.className}
            apiProps={props.apiProps}
            relationTable={props.relationTable}
            adminForm={props.adminForm}
            allowCreate={props.allowCreate}
            subjectId={props.subjectId}
            identityId={props.identityId}
            leftModelAdminForm={props.leftModelAdminForm}
            rightModelAdminForm={props.rightModelAdminForm}
            leftModelAdminFormLabel={props.leftModelAdminFormLabel}
            rightModelAdminFormLabel={props.rightModelAdminFormLabel}
          />
        </Provider>
      </Suspense>
    </ErrorBoundary>
  );
}
