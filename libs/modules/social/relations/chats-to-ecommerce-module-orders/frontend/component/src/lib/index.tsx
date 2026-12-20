import type { ComponentType } from "react";
import type { IComponentProps } from "./interface";
import { variants } from "./variants";

export function Component(props: IComponentProps) {
  const Variant = variants[props.variant] as ComponentType<IComponentProps>;
  return <Variant {...props} />;
}
