import { Component as Widget } from "../../../widget";
import { variant, type IComponentProps } from "./interface";

export function Component({
  children,
  language,
  activePath,
  items,
  layoutId = "profile",
  layoutsToWidgets = [],
  widgetsToExternalWidgets,
}: IComponentProps) {
  const slots = layoutsToWidgets
    .filter((row) => row.layoutId === layoutId)
    .sort((a, b) => a.orderIndex - b.orderIndex);
  return (
    <div
      data-module="host"
      data-model="layout"
      data-variant={variant}
      data-id={layoutId}
      data-ds-block="host.layout.profile"
      className="mx-auto grid min-w-0 max-w-7xl items-start gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(15rem,24%)_minmax(0,1fr)] lg:px-8"
    >
      {slots.length > 0 && (
        <aside className="grid min-w-0 gap-4 lg:sticky lg:top-24">
          {slots.map((row) => (
            <Widget
              key={row.widgetId}
              variant={row.variant}
              widgetId={row.widgetId}
              widgetsToExternalWidgets={widgetsToExternalWidgets}
              activePath={activePath}
              language={language}
              items={items}
            />
          ))}
        </aside>
      )}
      <div className="min-w-0 [&_[data-variant=content-ecommerce-default]]:p-0 [&_[data-variant=content-wallet-accounts]]:p-0">
        {children}
      </div>
    </div>
  );
}
