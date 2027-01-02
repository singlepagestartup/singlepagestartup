import type { ReactNode } from "react";
export const variant = "content-ecommerce-default" as const;
export interface IComponentProps {
  variant?: typeof variant;
  title: string;
  headingLevel?: 1 | 2;
  action?: ReactNode;
  children?: ReactNode;
}
export interface IComponentPropsExtended extends IComponentProps {}
