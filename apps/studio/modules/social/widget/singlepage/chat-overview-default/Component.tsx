import { Component as Chat } from "../../../chat";
import type { IComponentProps } from "./interface";
export function Component(props: IComponentProps) {
  return (
    <div
      data-module="social"
      data-model="widget"
      data-variant="chat-overview-default"
      data-ds-block="social.widget.chat-overview-default"
      className="contents"
    >
      <Chat {...props} variant="chat-overview-default" />
    </div>
  );
}
