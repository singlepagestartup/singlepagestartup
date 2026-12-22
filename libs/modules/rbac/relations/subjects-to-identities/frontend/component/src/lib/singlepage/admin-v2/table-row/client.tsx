"use client";

import "client-only";
import { Component as Skeleton } from "@sps/shared-frontend-components/singlepage/admin-v2/table-row/Skeleton";
import { Component as ChildComponent } from "./Component";
import { api } from "@sps/rbac/relations/subjects-to-identities/sdk/client";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  const query = api.findById({
    id: props.data.id,
    params: props.apiProps?.params,
    options: props.apiProps?.options,
    reactQueryOptions: { retry: false },
  });
  const data = query.data;
  if (query.isLoading || query.isPending) {
    return <Skeleton />;
  }
  if (
    query.status === "error" &&
    (query.error as { status?: number } | null)?.status !== 404
  ) {
    return <p role="alert">Couldn’t load the identity association.</p>;
  }
  if (!data || query.status === "error") {
    return <p>No identity association found.</p>;
  }
  return (
    <ChildComponent
      language={props.language}
      isServer={false}
      variant={props.variant}
      module={props.module}
      name={props.name}
      data={data}
      readOnly={props.readOnly}
      className={props.className}
      leftModelAdminForm={props.leftModelAdminForm}
      rightModelAdminForm={props.rightModelAdminForm}
      leftModelAdminFormLabel={props.leftModelAdminFormLabel}
      rightModelAdminFormLabel={props.rightModelAdminFormLabel}
    />
  );
}
