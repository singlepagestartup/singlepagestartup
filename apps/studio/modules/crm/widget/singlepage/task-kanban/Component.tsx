import { Component as Task } from "../../../task";
import type { IComponentProps } from "./interface";
export function Component(props: IComponentProps) {
  return <Task {...props} variant="task-kanban" />;
}
