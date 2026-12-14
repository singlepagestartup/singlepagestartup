import { Presentation } from "../Presentation";
import { ClientComponent } from "./ClientComponent";
import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  return (
    <Presentation
      widgetId={props.data.id}
      language={props.language}
      isServer={props.isServer}
      variant={props.variant}
    >
      <ClientComponent
        language={props.language}
        socialModuleProfileId={props.socialModuleProfileId}
        blogModuleArticleId={props.blogModuleArticleId}
      />
    </Presentation>
  );
}
