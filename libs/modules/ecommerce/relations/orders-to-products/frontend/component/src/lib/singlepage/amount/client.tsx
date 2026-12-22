"use client";

import "client-only";
import { useEffect } from "react";
import type { IComponentProps } from "./interface";
import { api } from "@sps/ecommerce/relations/orders-to-products/sdk/client";
import { scalarAmount } from "./scalar";

export default function Client(props: IComponentProps) {
  const { set, children } = props;
  const { data } = api.total({
    id: props.data.id,
    ...props.apiProps,
    reactQueryOptions: { enabled: Boolean(props.data.id) },
  });
  const amount = scalarAmount(data);

  useEffect(() => {
    set?.(amount);
  }, [set, amount]);

  return amount !== undefined && children ? children({ data: amount }) : null;
}
