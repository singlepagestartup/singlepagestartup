import type { IContentRenderer } from "@sps/shared-frontend-api";

export const render: IContentRenderer = ({ blocks }) =>
  blocks.filter(({ type }) => type === "link");
