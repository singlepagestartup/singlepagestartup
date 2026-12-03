"use client";

import "client-only";
import { Component as Skeleton } from "@sps/shared-frontend-components/singlepage/admin-v2/table-row/Skeleton";
import { Component as ChildComponent } from "./Component";
import { useRecords } from "../table/client";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  const query = useRecords({
    params: {
      ...props.apiProps?.params,
      filters: {
        ...props.apiProps?.params?.filters,
        and: [
          ...(props.apiProps?.params?.filters?.and ?? []),
          { column: "id", method: "eq", value: props.data.id },
        ],
      },
      offset: 0,
      limit: 1,
    },
    options: props.apiProps?.options,
  });
  const data = query.data?.[0];
  if (query.status === "pending") {
    return <Skeleton />;
  }
  if (query.status === "error") {
    return <p role="alert">Couldn’t load the identity association.</p>;
  }
  if (!data) {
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
