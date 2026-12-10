import { Component as WidgetsToWebsiteBuilderModuleWidgets } from "@sps/rbac/relations/widgets-to-website-builder-module-widgets/frontend/component";
import { Component as Content } from "./Content";
import type { IComponentPropsExtended } from "./interface";
export function Component(props: IComponentPropsExtended) {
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
                <Content
                  isServer={props.isServer}
                  language={props.language || "en"}
                  ecommerceModuleCategorySlug={
                    props.ecommerceModuleCategorySlug
                  }
                />
              </WidgetsToWebsiteBuilderModuleWidgets>
            ))
          ) : (
            <p role="alert">Commerce content is unavailable.</p>
          )
        }
      </WidgetsToWebsiteBuilderModuleWidgets>
    </div>
  );
}
