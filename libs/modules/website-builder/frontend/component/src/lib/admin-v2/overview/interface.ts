import { ISpsComponentBase } from "@sps/ui-adapter";
import type { ReactNode } from "react";

export interface IComponentProps extends ISpsComponentBase {
  url: string;
  protectedWidgets?: ReactNode;
}

export interface IComponentPropsExtended extends IComponentProps {}
