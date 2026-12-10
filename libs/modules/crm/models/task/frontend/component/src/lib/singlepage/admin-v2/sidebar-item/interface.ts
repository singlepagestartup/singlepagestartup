import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "admin-v2-sidebar-item" as const;

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  href: string;
  isActive: boolean;
}

export interface IComponentPropsExtended extends IComponentProps {}
