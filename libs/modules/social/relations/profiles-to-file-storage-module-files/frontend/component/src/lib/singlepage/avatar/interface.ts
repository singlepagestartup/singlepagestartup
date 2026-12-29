import type { IComponentProps as IDefaultProps } from "../default/interface";

export const variant = "avatar";
export interface IComponentProps extends Omit<IDefaultProps, "variant"> {
  variant: typeof variant;
}
