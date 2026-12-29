import type { IComponentProps as IHiddenProps } from "@sps/shared-frontend-components/singlepage/hidden/interface";

export const variant = "avatar-history";
export interface IComponentProps extends Omit<IHiddenProps, "variant"> {
  variant: typeof variant;
}
