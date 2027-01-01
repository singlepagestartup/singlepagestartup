import { Component as EcommerceModuleWidget } from "../../../../ecommerce/widget";
import type { IComponentProps } from "./interface";

export function Component({
  variant = "subject-me-ecommerce-module-deposit-find",
  ...deposit
}: IComponentProps = {}) {
  return (
    <div data-module="rbac" data-model="widget" data-variant={variant}>
      <EcommerceModuleWidget {...deposit} variant="deposit-find" />
    </div>
  );
}
