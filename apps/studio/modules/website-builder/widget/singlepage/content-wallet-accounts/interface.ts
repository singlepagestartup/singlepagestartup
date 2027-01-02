import type { ReactNode } from "react";
export const variant = "content-wallet-accounts" as const;
export interface IComponentProps {
  variant?: typeof variant;
  language?: "en" | "ru";
  title?: string;
  action?: ReactNode;
  walletHeader?: ReactNode;
  tabs?: ReactNode;
  userName?: string;
  notice?: ReactNode;
  selector?: ReactNode;
  children?: ReactNode;
  balance?: ReactNode;
  currencies?: ReactNode;
  activity?: ReactNode;
  offers?: ReactNode;
  operation?: ReactNode;
}
export interface IComponentPropsExtended extends IComponentProps {}
