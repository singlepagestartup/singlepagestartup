import type { IContentRenderer } from "./interface";

export const renderMarkdownDefault: IContentRenderer = ({
  blocks,
  children,
}) => [...blocks, ...children.flatMap((child) => child.blocks)];

export const renderMarkdownHidden: IContentRenderer = () => [];
