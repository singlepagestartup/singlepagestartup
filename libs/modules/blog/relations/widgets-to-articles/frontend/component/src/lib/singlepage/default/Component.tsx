import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as Article } from "@sps/blog/models/article/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <Article
      language={props.language}
      variant="find-by-id"
      isServer={props.isServer}
      id={props.data.articleId}
    >
      {({ data: entity }) =>
        entity && entity.variant !== "hidden" ? (
          <div
            data-module="blog"
            data-relation="widgets-to-articles"
            data-id={props.data?.id}
            data-variant={props.variant}
            className={cn(
              "w-full flex flex-col",
              props.data.className,
              props.className,
            )}
          >
            <Article
              key={entity.id}
              isServer={props.isServer}
              variant={(props.articleVariant || entity.variant) as any}
              dataSource="props"
              data={entity}
              language={props.language}
              layout={props.cardLayout}
              author={props.renderAuthor?.({ data: entity, size: "xs" })}
            />
          </div>
        ) : null
      }
    </Article>
  );
}
