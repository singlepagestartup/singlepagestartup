import type {
  IContentRenderContext,
  IContentRenderer,
} from "@sps/shared-frontend-api";

const media = "blog/relations/articles-to-file-storage-module-files";

export function renderWithCover(
  { blocks, children }: IContentRenderContext,
  preferred: "default" | "guide-cover",
) {
  const covers = children.filter(({ relation }) => relation === media);
  const cover =
    covers.find(({ relationVariant }) => relationVariant === preferred) ??
    covers.find(({ relationVariant }) => relationVariant === "default");
  return [
    ...(cover?.blocks ?? []),
    ...blocks,
    ...children
      .filter(({ relation }) => relation !== media)
      .flatMap(({ blocks }) => blocks),
  ];
}

export const render: IContentRenderer = (context) =>
  renderWithCover(context, "default");
