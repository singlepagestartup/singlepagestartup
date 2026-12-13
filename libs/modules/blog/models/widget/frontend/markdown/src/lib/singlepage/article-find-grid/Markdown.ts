import type { IContentRenderer } from "@sps/shared-frontend-api";

const presentation = "blog/relations/widgets-to-website-builder-module-widgets";

export const render: IContentRenderer = ({ blocks, children }) => {
  const frames = children.filter(({ relation }) => relation === presentation);
  const rows = children
    .filter(({ relation }) => relation !== presentation)
    .flatMap(({ blocks }) => blocks);
  if (!frames.length) {
    return [...blocks, ...rows];
  }
  return frames.flatMap(({ blocks }) => [...blocks, ...rows]);
};
