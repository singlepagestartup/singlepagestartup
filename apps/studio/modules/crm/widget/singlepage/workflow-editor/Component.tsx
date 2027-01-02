import { Component as Funnel } from "../../../funnel";
import type { IComponentProps } from "./interface";
export function Component(props: IComponentProps) {
  return <Funnel {...props} variant="workflow-editor" />;
}
