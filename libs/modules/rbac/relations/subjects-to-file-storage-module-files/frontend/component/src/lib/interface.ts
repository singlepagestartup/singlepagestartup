import type { IComponentProps as ISpsLiteComponentProps } from "./singlepage/interface";
import type { IComponentProps as IStartupComponentProps } from "./startup/interface";

export type IComponentProps =
  | Exclude<
      ISpsLiteComponentProps,
      { variant: IStartupComponentProps["variant"] }
    >
  | IStartupComponentProps;
