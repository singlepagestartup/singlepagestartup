import type { IComponentProps as IEcommerceModuleWidgetProps } from "../../../../ecommerce/widget";

export const variant = "subject-me-ecommerce-module-deposit-find" as const;

export interface IComponentProps extends Omit<
  Extract<IEcommerceModuleWidgetProps, { variant: "deposit-find" }>,
  "variant"
> {
  variant?: typeof variant;
}

export interface IComponentPropsExtended extends IComponentProps {}
