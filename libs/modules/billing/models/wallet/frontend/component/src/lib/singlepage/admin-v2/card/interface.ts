import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "admin-v2-card";

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
}

export interface IComponentPropsExtended extends IComponentProps {}
