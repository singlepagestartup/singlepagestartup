import { internationalization } from "@sps/shared-configuration";
import { Component as WidgetsToWebsiteBuilderModuleWidgets } from "@sps/rbac/relations/widgets-to-website-builder-module-widgets/frontend/component";
import type { ReactNode } from "react";
import type { IComponentPropsExtended as EmailProps } from "./subject-me-authentication-select-method-default/interface";
import type { IComponentPropsExtended as MethodProps } from "./subject/authentication/select-method-default/interface";

export function AuthenticationPresentation({
  widget: props,
  children,
}: {
  widget: EmailProps | MethodProps;
  children: ReactNode;
}) {
  return (
    <div
      data-module="rbac"
      data-model="widget"
      data-variant={props.variant}
      data-id={props.data.id}
      className="w-full min-w-0"
    >
      <WidgetsToWebsiteBuilderModuleWidgets
        language={props.language}
        isServer={props.isServer}
        variant="find"
        apiProps={{
          params: {
            filters: {
              and: [{ column: "widgetId", method: "eq", value: props.data.id }],
            },
          },
        }}
      >
        {({ data }) =>
          data?.length === 1 ? (
            data.map((link) => (
              <WidgetsToWebsiteBuilderModuleWidgets
                key={link.id}
                isServer={props.isServer}
                variant="default"
                dataSource="props"
                data={link}
                language={props.language}
              >
                {children}
              </WidgetsToWebsiteBuilderModuleWidgets>
            ))
          ) : (
            <p role="alert">
              {(props.language || internationalization.defaultLanguage.code) ===
              "ru"
                ? "Страница входа недоступна."
                : "Authentication content is unavailable."}
            </p>
          )
        }
      </WidgetsToWebsiteBuilderModuleWidgets>
    </div>
  );
}
