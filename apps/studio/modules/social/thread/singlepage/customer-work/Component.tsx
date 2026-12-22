import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      renderChat={props.renderChat}
      title={props.title}
      reference={props.reference}
      orderId={props.orderId}
      operator={props.operator}
      handoff={props.handoff}
      messages={props.messages}
      files={props.files}
      resultStatus={props.resultStatus}
      price={props.price}
      delivery={props.delivery}
      onSend={props.onSend}
      onHandoff={props.onHandoff}
      onAddToCart={props.onAddToCart}
      onCheckout={props.onCheckout}
    />
  );
}
