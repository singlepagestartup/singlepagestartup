import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      profilesToChats={props.profilesToChats}
      chatsToMessages={props.chatsToMessages}
      chatsToThreads={props.chatsToThreads}
      chatsToActions={props.chatsToActions}
      variant={props.variant}
      id={props.id}
      data={props.data}
      className={props.className}
      language={props.language}
      isServer={props.isServer}
    />
  );
}
