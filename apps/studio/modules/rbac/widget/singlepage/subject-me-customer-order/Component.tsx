import { Support } from "./Support";
import type { IComponentProps } from "./interface";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { Component as Subject } from "../../../subject";
export function Component(props: IComponentProps) {
  return (
    <div
      data-module="rbac"
      data-model="widget"
      data-variant="subject-me-customer-order"
    >
      <WebsiteBuilderModuleWidget
        variant="content-ecommerce-default"
        title={props.language === "en" ? "Order" : "Заказ"}
      >
        <Subject
          language={props.language}
          variant="me-ecommerce-module-order-detail-customer-default"
          order={props.order}
          discussion={
            props.discussion ??
            (props.canOpenSupport !== false ? (
              <Support
                key={props.order?.id}
                repeatHref={props.repeatHref}
                supportMessages={props.supportMessages}
                onMessage={props.onMessage}
                order={props.order}
                language={props.language}
              />
            ) : undefined)
          }
        />
      </WebsiteBuilderModuleWidget>
    </div>
  );
}
