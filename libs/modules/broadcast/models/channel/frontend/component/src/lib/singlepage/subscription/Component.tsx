import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="broadcast"
      data-model="channel"
      data-id={props.data.id}
      data-variant={props.variant}
      className="flex-col gap-2 mx-auto w-full border hidden"
    >
      <ClientComponent language={props.language} channelId={props.data.id} />
    </div>
  );
}
