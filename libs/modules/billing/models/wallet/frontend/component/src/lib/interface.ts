import type { IComponentProps as ISinglepageComponentProps } from "./singlepage/interface";
import type { IComponentProps as IStartupComponentProps } from "./startup/interface";

export type IComponentProps =
  | Exclude<
      ISinglepageComponentProps,
      { variant: IStartupComponentProps["variant"] }
    >
  | IStartupComponentProps;
