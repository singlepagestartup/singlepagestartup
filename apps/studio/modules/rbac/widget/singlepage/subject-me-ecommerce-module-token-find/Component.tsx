import { Component as EcommerceModuleWidget } from "../../../../ecommerce/widget";
import type { IComponentProps } from "./interface";

export function Component({
  variant = "subject-me-ecommerce-module-token-find",
  ...deposit
}: IComponentProps = {}) {
  return (
    <div data-module="rbac" data-model="widget" data-variant={variant}>
      <EcommerceModuleWidget {...deposit} variant="token-find" />
    </div>
  );
}
