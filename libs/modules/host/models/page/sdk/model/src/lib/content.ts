import { z } from "zod";

export interface IPageContentHeading {
  type: "heading";
  level: 1 | 2 | 3 | 4 | 5 | 6;
  text: string;
}

export interface IPageContentParagraph {
  type: "paragraph";
  text: string;
}

export interface IPageContentLink {
  type: "link";
  text: string;
  href: string;
}

export interface IPageContentList {
  type: "list";
  ordered: boolean;
  items: IPageContentBlock[][];
}

export type IPageContentBlock =
  | IPageContentHeading
  | IPageContentParagraph
  | IPageContentLink
  | IPageContentList;

export interface IPageContentResult {
  language: string;
  blocks: IPageContentBlock[];
  chrome?: IPageContentBlock[];
}

export const pageContentQuerySchema = z.object({
  url: z
    .string()
    .max(2048)
    .regex(/^\/(?!\/)[^\\?#\p{Cc}]*$/u),
});

const blockSchema: z.ZodType<IPageContentBlock> = z.lazy(() =>
  z.discriminatedUnion("type", [
    z.object({
      type: z.literal("heading"),
      level: z.union([
        z.literal(1),
        z.literal(2),
        z.literal(3),
        z.literal(4),
        z.literal(5),
        z.literal(6),
      ]),
      text: z.string(),
    }),
    z.object({ type: z.literal("paragraph"), text: z.string() }),
    z.object({ type: z.literal("link"), text: z.string(), href: z.string() }),
    z.object({
      type: z.literal("list"),
      ordered: z.boolean(),
      items: z.array(z.array(blockSchema)),
    }),
  ]),
);

export const pageContentResponseSchema = z.object({
  data: z.object({
    language: z.string().regex(/^[A-Za-z0-9-]+$/),
    blocks: z.array(blockSchema).min(1),
    chrome: z.array(blockSchema).optional(),
  }),
});
