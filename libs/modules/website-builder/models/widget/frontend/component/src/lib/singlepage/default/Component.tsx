import { IComponentPropsExtended } from "./interface";
import { TipTap } from "@sps/shared-ui-shadcn";
import { TipTapContent } from "@sps/shared-ui-shadcn/tiptap/content";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as WidgetsToFileStorageModuleFiles } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/frontend/component";
import { Component as WidgetsToButtonsArrays } from "@sps/website-builder/relations/widgets-to-buttons-arrays/frontend/component";
import { Component as WidgetsToSliders } from "@sps/website-builder/relations/widgets-to-sliders/frontend/component";
import { Component as WidgetsToFeatures } from "@sps/website-builder/relations/widgets-to-features/frontend/component";

export function Component(props: IComponentPropsExtended) {
  const subtitle = props.data.subtitle?.[props.language];
  return (
    <section
      data-module="website-builder"
      data-model="widget"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn(
        "w-full flex flex-col",
        props.data.className || "px-2 py-20 lg:py-32",
        props.className,
      )}
    >
      <div className="w-full flex items-start flex-col gap-5 mx-auto max-w-7xl">
        {subtitle ? (
          <TipTapContent
            className="text-base tracking-tight text-gray-600 sm:text-md md:text-xl max-w-xl"
            typography="inherit"
            value={subtitle}
          />
        ) : null}
        {props.data?.title ? (
          <h1 className="text-4xl font-bold tracking-tight xl:inline text-gray-900 sm:text-5xl md:text-6xl max-w-3xl">
            {props.data?.title[props.language]}
          </h1>
        ) : null}
        {props.data.description?.[props.language] ? (
          <TipTap value={props.data.description[props.language] ?? ""} />
        ) : null}
        <div className="mx-auto my-5 max-w-md flex flex-col sm:flex-row justify-center md:mt-8 gap-4">
          <WidgetsToButtonsArrays
            language={props.language}
            isServer={props.isServer}
            variant="find"
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "widgetId",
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
                  <WidgetsToButtonsArrays
                    key={entity.id}
                    isServer={props.isServer}
                    variant={entity.variant as any}
                    dataSource="props"
                    data={entity}
                    language={props.language}
                  />
                );
              });
            }}
          </WidgetsToButtonsArrays>
        </div>
        {props.children}
        <div className="w-full">
          <WidgetsToFileStorageModuleFiles
            language={props.language}
            isServer={props.isServer}
            variant="find"
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "widgetId",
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
                  <WidgetsToFileStorageModuleFiles
                    key={entity.id}
                    isServer={props.isServer}
                    variant={entity.variant as any}
                    dataSource="props"
                    data={entity}
                    language={props.language}
                  />
                );
              });
            }}
          </WidgetsToFileStorageModuleFiles>
        </div>
        <div className="w-full flex">
          <WidgetsToSliders
            language={props.language}
            isServer={props.isServer}
            variant="find"
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "widgetId",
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
                  <WidgetsToSliders
                    key={entity.id}
                    isServer={props.isServer}
                    variant={entity.variant as any}
                    dataSource="props"
                    data={entity}
                    language={props.language}
                  />
                );
              });
            }}
          </WidgetsToSliders>
        </div>
        <div className="w-full flex">
          <WidgetsToFeatures
            language={props.language}
            isServer={props.isServer}
            variant="find"
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "widgetId",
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
                  <WidgetsToFeatures
                    key={entity.id}
                    isServer={props.isServer}
                    variant={entity.variant as any}
                    dataSource="props"
                    data={entity}
                    language={props.language}
                  />
                );
              });
            }}
          </WidgetsToFeatures>
        </div>
      </div>
    </section>
  );
}
