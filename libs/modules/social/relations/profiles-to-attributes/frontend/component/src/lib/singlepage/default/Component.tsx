import { IComponentPropsExtended } from "./interface";
import { Component as Attribute } from "@sps/social/models/attribute/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="social"
      data-relation="profiles-to-attributes"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn(
        "w-full flex flex-col",
        props.data.className,
        props.className,
      )}
    >
      <Attribute
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.attributeId}
      >
        {({ data: entity }) =>
          entity ? (
            <Attribute
              key={entity.id}
              isServer={props.isServer}
              variant="default"
              data={entity}
              field={props.attributeField}
              language={props.language}
            />
          ) : null
        }
      </Attribute>
    </div>
  );
}
