import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      chatsToThreads={props.chatsToThreads}
      threadsToMessages={props.threadsToMessages}
      threadsToActions={props.threadsToActions}
      threadsToEcommerceModuleProducts={props.threadsToEcommerceModuleProducts}
      variant={props.variant}
      id={props.id}
      data={props.data}
      className={props.className}
      language={props.language}
      isServer={props.isServer}
    />
  );
}
