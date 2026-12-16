import type { IComponentProps } from "./interface";
import Server from "../email-verification-code/server";
import { Component as Message } from "./Component";

export type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return <Server {...props} Message={Message} />;
}
