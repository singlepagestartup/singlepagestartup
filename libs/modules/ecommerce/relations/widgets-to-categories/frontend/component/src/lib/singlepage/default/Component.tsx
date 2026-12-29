import { IComponentPropsExtended } from "./interface";
import { Component as Category } from "@sps/ecommerce/models/category/frontend/component";
import { cn } from "@sps/shared-frontend-client-utils";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="ecommerce"
      data-relation="widgets-to-categories"
      data-id={props.data?.id}
      data-variant={props.variant}
      className={cn("w-full flex", props.data.className, props.className)}
    >
      <Category
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.categoryId}
      >
        {({ data: entity }) =>
          entity ? (
            <Category
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              dataSource="props"
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </Category>
    </div>
  );
}
