import { Component as EcommerceModuleWidget } from "../../../../ecommerce/widget";
import { Component as Subject } from "../../../subject";
import { variant, type IComponentProps } from "./interface";

const placement = {
  id: "subject-deposit-link",
  widgetId: "subject-deposit",
  ecommerceModuleWidgetId: "deposit-products",
};

export function Component({
  language = "en",
  cart,
  walletHref,
  linkTarget,
  empty,
  unavailable,
  longValues,
  allowedProviders,
}: IComponentProps = {}) {
  return (
    <div
      data-module="rbac"
      data-model="widget"
      data-variant={variant}
      data-id={placement.widgetId}
    >
      <div
        data-module="rbac"
        data-relation="widgets-to-ecommerce-module-widgets"
        data-variant="default"
        data-id={placement.id}
      >
        <EcommerceModuleWidget
          variant="deposit-find"
          widgetId={placement.ecommerceModuleWidgetId}
          language={language}
          purchase={
            <Subject
              variant="ecommerce-module-order-create-default"
              language={language}
              cart={cart}
              walletHref={walletHref}
              linkTarget={linkTarget}
              empty={empty}
              unavailable={unavailable}
              longValues={longValues}
              allowedProviders={allowedProviders}
            />
          }
        />
      </div>
    </div>
  );
}
