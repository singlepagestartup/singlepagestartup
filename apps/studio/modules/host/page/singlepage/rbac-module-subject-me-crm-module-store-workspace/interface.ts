import type { IComponentProps as IWidgetProps } from "../../../../rbac/widget";
type StoreProps = Extract<
  IWidgetProps,
  { variant: "subject-me-crm-module-store-workspace" }
>;
export const variant =
  "rbac-module-subject-me-crm-module-store-workspace" as const;
export interface IComponentProps extends Pick<
  StoreProps,
  "screen" | "storeId"
> {
  variant?: typeof variant;
  language?: "en" | "ru";
  empty?: boolean;
  state?: "ready" | "loading" | "error";
  walletView?: Exclude<
    import("../rbac-module-subject-me-money/interface").IAccountView,
    "exchange" | "no-bank"
  >;
  longValues?: boolean;
}
export interface IComponentPropsExtended extends IComponentProps {}
