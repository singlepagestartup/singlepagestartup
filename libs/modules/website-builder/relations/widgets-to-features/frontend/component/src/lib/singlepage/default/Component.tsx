import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as Feature } from "@sps/website-builder/models/feature/frontend/component";
import type { IModel as IFeature } from "@sps/website-builder/models/feature/sdk/model";

export function Component(props: IComponentPropsExtended) {
  const renderFeature = (entity: IFeature) => (
    <Feature
      key={entity.id}
      isServer={props.isServer}
      variant={entity.variant as any}
      dataSource="props"
      data={entity}
      language={props.language}
      selectionGroupId={props.selectionGroupId}
      initiallySelected={props.initiallySelected}
      children={props.children}
    />
  );

  return (
    <div
      data-module="website-builder"
      data-relation="widgets-to-features"
      data-id={props.data?.id || ""}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      {props.feature && props.feature.id === props.data.featureId ? (
        renderFeature(props.feature)
      ) : (
        <Feature
          language={props.language}
          isServer={props.isServer}
          variant="find"
          apiProps={{
            params: {
              filters: {
                and: [
                  {
                    column: "id",
                    method: "eq",
                    value: props.data?.featureId,
                  },
                ],
              },
            },
          }}
        >
          {({ data }) => data?.map(renderFeature)}
        </Feature>
      )}
    </div>
  );
}
