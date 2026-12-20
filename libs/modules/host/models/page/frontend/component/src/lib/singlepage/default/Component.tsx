import { IComponentPropsExtended, ILayoutWidgetsProps } from "./interface";
import type { IComponentPropsExtended as INoindexProps } from "../noindex/interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as PagesToLayouts } from "@sps/host/relations/pages-to-layouts/frontend/component";
import { Component as PagesToWidgets } from "@sps/host/relations/pages-to-widgets/frontend/component";
import { Component as LayoutsToWidgets } from "@sps/host/relations/layouts-to-widgets/frontend/component";
import { Component as Widget } from "@sps/host/models/widget/frontend/component";

export function Component(props: IComponentPropsExtended | INoindexProps) {
  return (
    <div
      data-module="host"
      data-model="page"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn(
        "w-full flex flex-col",
        props.data.className,
        props.className,
      )}
    >
      <PagesToLayouts
        language={props.language}
        isServer={props.isServer}
        variant="find"
        apiProps={{
          params: {
            filters: {
              and: [
                {
                  column: "pageId",
                  method: "eq",
                  value: props.data.id,
                },
                {
                  column: "variant",
                  method: "eq",
                  value: "default",
                },
              ],
            },
          },
        }}
      >
        {({ data }) => {
          return data?.map((entity) => {
            return (
              <PagesToLayouts
                key={entity.id}
                isServer={props.isServer}
                variant={entity.variant as any}
                dataSource="props"
                data={entity}
                language={props.language}
                before={
                  <LayoutWidgets
                    isServer={props.isServer}
                    language={props.language}
                    url={props.url}
                    layoutId={entity.layoutId}
                    slot="default"
                  />
                }
                after={
                  <LayoutWidgets
                    isServer={props.isServer}
                    language={props.language}
                    url={props.url}
                    layoutId={entity.layoutId}
                    slot="additional"
                  />
                }
              >
                <PagesToWidgets
                  language={props.language}
                  isServer={props.isServer}
                  variant="find"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "pageId",
                            method: "eq",
                            value: props.data.id,
                          },
                        ],
                      },
                    },
                  }}
                >
                  {({ data }) => {
                    return data?.map((entity) => {
                      return (
                        <PagesToWidgets
                          key={entity.id}
                          isServer={props.isServer}
                          variant={entity.variant as any}
                          dataSource="props"
                          data={entity}
                          url={props.url}
                          language={props.language}
                        />
                      );
                    });
                  }}
                </PagesToWidgets>
              </PagesToLayouts>
            );
          });
        }}
      </PagesToLayouts>
    </div>
  );
}

function LayoutWidgets(props: ILayoutWidgetsProps) {
  // Keep one placeholder through the first placement's nested readers. Empty
  // and inaccessible slots release it when their final reader resolves.
  const skeleton =
    props.slot === "default" ? (
      <div
        aria-hidden
        className="box-content h-[var(--layout-before-height,--spacing(20))] w-full shrink-0 border-b border-transparent"
      />
    ) : undefined;

  return (
    <LayoutsToWidgets
      language={props.language}
      isServer={props.isServer}
      variant="find"
      skeleton={skeleton}
      apiProps={{
        params: {
          filters: {
            and: [
              { column: "layoutId", method: "eq", value: props.layoutId },
              { column: "variant", method: "eq", value: props.slot },
            ],
          },
        },
      }}
    >
      {({ data }) =>
        data?.map((link, index) => (
          <LayoutsToWidgets
            key={link.id}
            isServer={props.isServer}
            variant={props.slot}
            dataSource="props"
            data={link}
            language={props.language}
          >
            <Widget
              language={props.language}
              isServer={props.isServer}
              variant="find"
              skeleton={index === 0 ? skeleton : undefined}
              apiProps={{
                params: {
                  filters: {
                    and: [{ column: "id", method: "eq", value: link.widgetId }],
                  },
                },
              }}
            >
              {({ data: widgets }) =>
                widgets?.map((widget) => (
                  <Widget
                    key={widget.id}
                    isServer={props.isServer}
                    variant={widget.variant as any}
                    dataSource="props"
                    data={widget}
                    skeleton={index === 0 ? skeleton : undefined}
                    language={props.language}
                    url={props.url}
                  />
                ))
              }
            </Widget>
          </LayoutsToWidgets>
        ))
      }
    </LayoutsToWidgets>
  );
}
