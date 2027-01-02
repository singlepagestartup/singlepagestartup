import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { variant, type IComponentProps } from "./interface";
export function Component({
  items,
  language,
  activePath,
  widgetId = "profile-menu",
  widgetsToExternalWidgets = [],
}: IComponentProps) {
  return (
    <div
      data-module="host"
      data-model="widget"
      data-variant={variant}
      data-id={widgetId}
      data-ds-block="host.widget.profile-navigation"
    >
      {widgetsToExternalWidgets
        .filter((link) => link.widgetId === widgetId)
        .map((link) => (
          <RbacModuleWidget
            key={link.externalWidgetId}
            id={link.externalWidgetId}
            variant={link.externalVariant}
            activePath={activePath}
            language={language}
            items={items}
          />
        ))}
    </div>
  );
}
