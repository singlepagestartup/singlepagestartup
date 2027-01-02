import type { IComponentProps as ExternalProps } from "../../../../rbac/widget";
export const variant = "profile-navigation";
export type NavigationProps = Extract<
  ExternalProps,
  { variant: "subject-me-profile-navigation" }
>;
export interface IComponentProps extends Omit<NavigationProps, "variant"> {
  variant?: typeof variant;
  widgetId?: string;
  widgetsToExternalWidgets?: readonly {
    widgetId: string;
    externalWidgetId: string;
    externalVariant: NavigationProps["variant"];
  }[];
}
export interface IComponentPropsExtended extends IComponentProps {}
