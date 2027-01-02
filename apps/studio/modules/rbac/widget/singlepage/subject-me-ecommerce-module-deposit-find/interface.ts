import type { IComponentProps as SubjectProps } from "../../../subject";
export const variant = "subject-me-ecommerce-module-deposit-find" as const;
export interface IComponentProps extends Omit<
  Extract<SubjectProps, { variant: "ecommerce-module-order-create-default" }>,
  "variant"
> {
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
