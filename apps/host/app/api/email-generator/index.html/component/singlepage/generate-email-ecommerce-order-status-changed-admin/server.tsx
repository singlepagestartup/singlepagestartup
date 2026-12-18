import "server-only";
import { Component } from "./Component";
import { orderNotificationSchema, type IComponentProps } from "./interface";

export default async function Server(props: IComponentProps) {
  const data = orderNotificationSchema.parse(props.data);
  return <Component {...props} data={data} />;
}
