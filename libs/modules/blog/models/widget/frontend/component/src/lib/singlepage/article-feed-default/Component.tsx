import { Component as Client } from "./client";
import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  return (
    <Client
      variant={props.variant}
      data={props.data}
      language={props.language}
      className={props.className}
      renderAuthor={props.isServer ? undefined : props.renderAuthor}
    />
  );
}
