import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as BlogModuleArticle } from "@sps/blog/models/article/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="social"
      data-relation="profiles-to-blog-module-articles"
      data-id={props.data?.id || ""}
      data-variant={props.variant}
      className={cn(
        "w-full flex flex-col",
        props.data.className,
        props.className,
      )}
    >
      <BlogModuleArticle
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
                  value: props.data.blogModuleArticleId,
                },
                { column: "variant", method: "ne", value: "hidden" },
              ],
            },
          },
        }}
      >
        {({ data }) => {
          return data?.map((entity) => {
            return (
              <BlogModuleArticle
                key={entity.id}
                isServer={props.isServer}
                variant="default"
                dataSource="props"
                data={entity}
                language={props.language}
              />
            );
          });
        }}
      </BlogModuleArticle>
    </div>
  );
}
