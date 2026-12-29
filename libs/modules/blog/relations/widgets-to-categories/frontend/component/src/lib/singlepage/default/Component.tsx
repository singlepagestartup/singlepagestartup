import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as Category } from "@sps/blog/models/category/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="blog"
      data-relation="widgets-to-categories"
      data-id={props.data?.id}
      data-variant={props.variant}
      className={cn(
        "w-full flex flex-col",
        props.data.className,
        props.className,
      )}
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
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </Category>
    </div>
  );
}
