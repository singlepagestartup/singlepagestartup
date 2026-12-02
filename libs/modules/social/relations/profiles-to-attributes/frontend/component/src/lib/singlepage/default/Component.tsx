import { IComponentPropsExtended } from "./interface";
import { Component as Attribute } from "@sps/social/models/attribute/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="social"
      data-relation="profiles-to-attributes"
      data-id={props.data?.id || ""}
      data-variant={props.variant}
      className={cn(
        "w-full flex flex-col",
        props.data.className,
        props.className,
      )}
    >
      <Attribute
        language={props.language}
        variant="find"
        isServer={props.isServer}
        apiProps={{
          params: {
            filters: {
              and: [
                {
                  column: "id",
                  method: "eq",
                  value: props.data.attributeId,
                },
              ],
            },
          },
        }}
      >
        {({ data }) => {
          return data?.map((entity, index) => {
            return (
              <Attribute
                key={index}
                isServer={props.isServer}
                variant="default"
                data={entity}
                field={props.attributeField}
                language={props.language}
              />
            );
          });
        }}
      </Attribute>
    </div>
  );
}
