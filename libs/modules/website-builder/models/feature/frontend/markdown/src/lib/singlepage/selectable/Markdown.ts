import type { IContentRenderer } from "@sps/shared-frontend-api";

export const render: IContentRenderer = ({
  blocks,
  children,
  renderVariant,
}) => [...blocks, ...(renderVariant?.("preview-scroll", children) ?? [])];
