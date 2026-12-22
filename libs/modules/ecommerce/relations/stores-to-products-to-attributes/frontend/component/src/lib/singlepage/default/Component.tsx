import { IComponentPropsExtended } from "./interface";
import { Component as Attribute } from "@sps/ecommerce/models/attribute/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="ecommerce"
      data-relation="stores-to-products-to-attributes"
      data-id={props.data?.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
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
          return data?.map((entity) => {
            return (
              <Attribute
                key={entity.id}
                isServer={props.isServer}
                variant={entity.variant as any}
                data={entity}
                language={props.language}
              />
            );
          });
        }}
      </Attribute>
    </div>
  );
}
