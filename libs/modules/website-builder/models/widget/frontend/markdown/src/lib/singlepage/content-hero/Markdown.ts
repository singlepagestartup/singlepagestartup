import type { IContentRenderer } from "@sps/shared-frontend-api";

const picture =
  "website-builder/relations/widgets-to-file-storage-module-files";
const features = "website-builder/relations/widgets-to-features";

export const render: IContentRenderer = ({ blocks, children, project }) => [
  ...project({ paragraphs: ["subtitle"] }),
  ...project({ title: 1, paragraphs: ["description"] }),
  ...blocks,
  ...children
    .filter(({ relation }) => relation !== picture && relation !== features)
    .flatMap(({ blocks }) => blocks),
  ...children
    .filter(({ relation }) => relation === picture)
    .flatMap(({ blocks }) => blocks),
  ...children
    .filter(({ relation }) => relation === features)
    .flatMap(({ blocks }) => blocks),
];
