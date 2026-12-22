"use client";

import { api } from "@sps/rbac/models/subject/sdk/client";
import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentPropsExtended } from "./interface";

export default function Reader(props: IComponentPropsExtended) {
  const methods = api.identityFind({
    id: props.data.id,
    options: {
      ...props.apiProps?.options,
      next: { ...props.apiProps?.options?.next },
    },
    reactQueryOptions: { retry: false },
  });

  return (
    <ClientComponent
      language={props.language}
      isServer={props.isServer}
      variant={props.variant}
      data={props.data}
      className={props.className}
      apiProps={props.apiProps}
      methods={{
        data: methods.data,
        isPending: methods.isPending,
        isError: methods.isError,
        refetch: methods.refetch,
      }}
    />
  );
}
