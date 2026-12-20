import { IComponentPropsExtended } from "./interface";
import Reader from "./client";

export function Component(props: IComponentPropsExtended) {
  return (
    <Reader
      language={props.language}
      isServer={props.isServer}
      variant="identity-settings-default"
      data={props.data}
      className={props.className}
      apiProps={props.apiProps}
    />
  );
}
