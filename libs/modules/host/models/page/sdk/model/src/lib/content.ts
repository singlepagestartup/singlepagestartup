import { z } from "zod";
import {
  isPublicMarkdownImageSource,
  type IPageContentBlock,
} from "@sps/shared-frontend-api";

export type {
  IPageContentBlock,
  IPageContentHeading,
  IPageContentImage,
  IPageContentLink,
  IPageContentList,
  IPageContentParagraph,
  IPageContentResult,
} from "@sps/shared-frontend-api";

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
      type: z.literal("image"),
      alt: z.string(),
      src: z.string().refine(isPublicMarkdownImageSource),
    }),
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
    partial: z.boolean().optional(),
  }),
});
