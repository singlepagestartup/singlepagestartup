"use server";

import "server-only";
import type { IComponentProps } from "./interface";
import { api } from "@sps/ecommerce/relations/orders-to-products/sdk/server";
import { scalarAmount } from "./scalar";

export default async function Server(props: IComponentProps) {
  if (!props.data.id) return null;
  const data = await api.total({ id: props.data.id, ...props.apiProps });
  const amount = scalarAmount(data);
  return amount !== undefined && props.children
    ? props.children({ data: amount })
    : null;
}
