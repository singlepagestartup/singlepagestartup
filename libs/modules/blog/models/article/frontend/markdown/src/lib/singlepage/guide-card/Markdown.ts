import type { IContentRenderer } from "@sps/shared-frontend-api";
import { renderWithCover } from "../card/Markdown";

export const render: IContentRenderer = (context) =>
  renderWithCover(context, "guide-cover");
