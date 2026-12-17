import { Component as Default } from "../default";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return <Default {...props} variant="default" />;
}
