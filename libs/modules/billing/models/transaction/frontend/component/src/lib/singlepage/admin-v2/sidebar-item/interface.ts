import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "admin-v2-sidebar-item";

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  url: string;
}

export interface IComponentPropsExtended extends IComponentProps {}
