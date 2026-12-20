"use client";

import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentPropsExtended } from "./interface";

export default function Reader(props: IComponentPropsExtended) {
  const orders = subjectApi.ecommerceModuleOrderList({
    id: props.data.id,
    params: {
      includePurchaseDetails: true,
      filters: {
        and: [{ column: "type", method: "eq", value: "history" }],
      },
    },
  });

  return (
    <ClientComponent
      key={props.data.id}
      data={props.data}
      variant={props.variant}
      isServer={false}
      language={props.language}
      orders={{
        data: orders.data,
        isPending: orders.isPending,
        isError: orders.isError,
        refetch: orders.refetch,
      }}
    />
  );
}
