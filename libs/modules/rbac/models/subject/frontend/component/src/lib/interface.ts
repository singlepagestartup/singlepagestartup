import { IComponentProps as ISinglepageComponentProps } from "./singlepage/interface";
import { IComponentProps as IStartupComponentProps } from "./startup/interface";
export type {
  IConfiguredPurchase,
  IConfiguratorActions,
} from "./singlepage/ecommerce-module/order/create-default/interface";

export type IComponentProps =
  | Exclude<
      ISinglepageComponentProps,
      { variant: IStartupComponentProps["variant"] }
    >
  | IStartupComponentProps;
