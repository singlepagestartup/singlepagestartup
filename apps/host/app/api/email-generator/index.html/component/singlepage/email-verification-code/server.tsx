import "server-only";
import { verificationCodeSchema } from "@sps/notification/models/template/sdk/model";
import type { IComponentProps } from "./interface";
import { Component } from "./Component";

export default async function Server(props: IComponentProps) {
  const data = verificationCodeSchema.safeParse(props.data);
  if (!data.success) {
    throw new Error("Validation error. Invalid email verification payload");
  }
  return <Component {...props} data={data.data} />;
}
