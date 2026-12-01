import type { ReactNode } from "react";
export interface IComponentProps {
  isServer: boolean;
  className?: string;
  language: string;
  url: string;
  renderCurrencySources?: (currencyId?: string) => ReactNode;
}

export interface IComponentPropsExtended extends IComponentProps {}

export interface IClientComponentProps extends Omit<
  IComponentProps,
  "isServer"
> {}
