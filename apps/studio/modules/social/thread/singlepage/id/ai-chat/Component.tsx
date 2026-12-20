import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IThreadIdProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      navigation={props.navigation}
      messageCreate={props.messageCreate}
      knowledge={props.knowledge}
      knowledgeUpdate={props.knowledgeUpdate}
      knowledgeSourceIds={props.knowledgeSourceIds}
      documentDownload={props.documentDownload}
    />
  );
}
