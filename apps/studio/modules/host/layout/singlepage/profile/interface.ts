import type { ReactNode } from "react";
import type { IComponentProps as WidgetProps } from "../../../widget";
export const variant = "profile";
type Navigation = Extract<WidgetProps, { variant: "profile-navigation" }>;
export interface IComponentProps extends Pick<
  Navigation,
  "activePath" | "language" | "items" | "widgetsToExternalWidgets"
> {
  variant?: typeof variant;
  children?: ReactNode;
  layoutId?: string;
  layoutsToWidgets?: readonly {
    layoutId: string;
    widgetId: string;
    variant: Navigation["variant"];
    orderIndex: number;
  }[];
}
export interface IComponentPropsExtended extends IComponentProps {}
