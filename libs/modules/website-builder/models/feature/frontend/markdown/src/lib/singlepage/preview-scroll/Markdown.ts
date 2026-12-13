import type { IContentRenderer } from "@sps/shared-frontend-api";

const attachments =
  "website-builder/relations/features-to-file-storage-module-files";

export const render: IContentRenderer = ({ blocks, children }) => [
  ...blocks,
  ...children
    .filter(({ relation }) => relation === attachments)
    .flatMap(({ blocks }) => blocks),
];
