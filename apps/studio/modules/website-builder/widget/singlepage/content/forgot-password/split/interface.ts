import type { ReactNode } from "react";
export const variant = "content-forgot-password-split" as const;
export interface IComponentProps {
  variant?: typeof variant;
  language?: "ru" | "en";
  children?: ReactNode;
}
export interface IComponentPropsExtended extends IComponentProps {}
