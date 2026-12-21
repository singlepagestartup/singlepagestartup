import { IComponentProps as ISinglepageComponentProps } from "./singlepage/interface";
import { IComponentProps as IStartupComponentProps } from "./startup/interface";

export type IComponentProps =
  | Exclude<
      ISinglepageComponentProps,
      { variant: IStartupComponentProps["variant"] }
    >
  | IStartupComponentProps;
export type { IProtectedMediaProviderProps } from "./singlepage/authenticated-content/interface";
