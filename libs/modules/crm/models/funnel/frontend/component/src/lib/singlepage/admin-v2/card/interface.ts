import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "admin-v2-card" as const;

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  href: string;
}

export interface IComponentPropsExtended extends IComponentProps {}
