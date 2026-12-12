import { Component as DefaultView } from "../default/Component";
import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  return (
    <DefaultView
      variant="default"
      data={props.data}
      isServer={props.isServer}
      language={props.language}
      className={props.className}
      prioritizeImage
    />
  );
}
