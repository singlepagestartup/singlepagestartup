import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      language={props.language}
      isServer={props.isServer}
      variant={props.variant}
      data={props.data}
      className={props.className}
      defaultProfileId={props.defaultProfileId}
      defaultBlogModuleArticleId={props.defaultBlogModuleArticleId}
      panelDepth={props.panelDepth}
      isTop={props.isTop}
    />
  );
}
