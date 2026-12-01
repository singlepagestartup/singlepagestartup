import type { ReactNode } from "react";
export const variant = "content-wallet-accounts" as const;
export interface IComponentProps {
  variant?: typeof variant;
  selector?: ReactNode;
  balance?: ReactNode;
  currencies?: ReactNode;
  activity?: ReactNode;
  offers?: ReactNode;
  operation?: ReactNode;
}
export interface IComponentPropsExtended extends IComponentProps {}
