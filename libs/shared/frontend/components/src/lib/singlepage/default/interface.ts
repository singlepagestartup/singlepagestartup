import { ISpsComponentBase } from "@sps/ui-adapter";
import { IFindByIdProps } from "@sps/shared-frontend-api";
import { ReactNode } from "react";

export interface IPlacementsProps {
  module: string;
  relation: string;
  variant: string;
  ids: readonly string[];
  inline?: boolean;
  children: ReactNode;
}

export interface IComponentProps<
  M extends { id: string },
  V,
> extends ISpsComponentBase {
  variant: V;
  data: M;
  /** The owning parent SDK reader supplies live data; this view performs no read. */
  dataSource?: "api" | "props";
  apiProps?: {
    params?: IFindByIdProps["params"];
    options?: IFindByIdProps["options"];
  };
  children?: ReactNode;
  className?: string;
}

export type IComponentPropsExtended<
  M extends { id: string },
  V,
  IComponentProps,
> = IComponentProps & {
  data: M;
};
