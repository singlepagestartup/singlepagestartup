import type { ReactNode } from "react";
import type { IModel } from "@sps/blog/models/article/sdk/model";
import { IComponentProps as ISinglepageComponentProps } from "./singlepage/interface";
import { IComponentProps as IStartupComponentProps } from "./startup/interface";

export type IComponentProps =
  | Exclude<
      ISinglepageComponentProps,
      { variant: IStartupComponentProps["variant"] }
    >
  | IStartupComponentProps;

export interface IAuthorSlotProps {
  data: IModel;
  size: "xs" | "sm";
  inverse?: boolean;
}
export type TRenderAuthor = (props: IAuthorSlotProps) => ReactNode;
