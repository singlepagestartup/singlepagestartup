import type { IComponentProps, ArticleCoverProps } from "./interface";
export type { ArticleCoverProps } from "./interface";
import fixture from "../admin-v2-table/data.json";

export const defaultArticleCoverProps = {
  coverImage: fixture.presentation.articles[0].coverImage,
  title: fixture.presentation.articles[0].coverAlt,
};

const frames = {
  balanced: "aspect-square",
  editorial: "aspect-square",
  compact: "aspect-square rounded-xl",
  module: "aspect-square",
  guide: "mb-4 aspect-[4/3] rounded-xl bg-default",
};

export function ArticleCover(props?: IComponentProps) {
  const { coverImage, title, id, fileId, placementId, layout } = {
    ...defaultArticleCoverProps,
    ...props,
  };
  return (
    <figure
      className={`w-full min-w-0 overflow-hidden ${layout ? frames[layout] : "aspect-square rounded-3xl bg-card"}`}
      data-ds-block="blog.article.cover"
      data-ds-layer="singlepage"
      data-module="blog"
      data-model="article"
      data-id={id}
      data-variant={props?.variant ?? "cover"}
    >
      <div
        className="contents"
        data-module={placementId ? "blog" : undefined}
        data-relation={
          placementId ? "articles-to-file-storage-module-files" : undefined
        }
        data-id={placementId}
        data-variant={placementId ? "default" : undefined}
      >
        <img
          data-module={fileId ? "file-storage" : undefined}
          data-model={fileId ? "file" : undefined}
          data-id={fileId}
          data-variant={fileId ? "default" : undefined}
          src={coverImage}
          alt={title}
          loading={layout ? "lazy" : undefined}
          className={
            layout === "guide" || layout === "module"
              ? "h-full w-full object-contain"
              : "h-full w-full object-cover"
          }
        />
      </div>
    </figure>
  );
}
