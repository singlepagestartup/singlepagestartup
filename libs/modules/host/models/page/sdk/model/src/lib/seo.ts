import { z } from "zod";
import {
  insertSchema as metadataInsertSchema,
  type IModel as IMetadata,
  type ISeoMetadata,
} from "@sps/host/models/metadata/sdk/model";
import { entityMetadataSchema } from "@sps/shared-utils/metadata";
import type { IResolvedPage } from "./index";
export type {
  ISeoImage,
  ISeoMetadata,
} from "@sps/host/models/metadata/sdk/model";

export interface IPageSeoResult {
  metadata: ISeoMetadata;
  structuredData: Record<string, unknown>[];
  diagnostics?: string[];
  /** Available only in the authenticated Page draft preview. */
  sources?: IPageSeoSources;
}

export interface IResolvedPageSeo extends IPageSeoResult {
  page: IResolvedPage;
}

export type SeoTextSource =
  "metadata" | "page-seo" | "page-field" | "primary" | "environment";

export interface ISeoCoverSource {
  kind:
    | "page"
    | "metadata-mask"
    | "metadata-file"
    | "primary-file"
    | "primary-mask"
    | "twitter-mask";
  fileId?: string;
  relationId?: string;
}

export interface IPageSeoSources {
  metadata?: Pick<
    IMetadata,
    | "id"
    | "title"
    | "description"
    | "opengraphTitle"
    | "opengraphDescription"
    | "opengraphImage"
    | "twitterTitle"
    | "twitterDescription"
    | "twitterImage"
  >;
  title?: SeoTextSource;
  description?: SeoTextSource;
  cover?: ISeoCoverSource;
  twitterCover?: ISeoCoverSource;
}

export const seoResolveSchema = z.object({
  url: z.string().max(2048).startsWith("/"),
});
export const seoPreviewSchema = seoResolveSchema
  .extend({
    metadata: metadataInsertSchema.partial(),
  })
  .strict();

export const pageSeoDraftSchema = z
  .object({
    id: z.string().uuid(),
    title: z.string().max(2000).optional(),
    description: z.string().max(65536).nullable().optional(),
    variant: z.string().max(100).optional(),
    metadata: entityMetadataSchema.optional(),
  })
  .strict();

export const pageSeoPreviewSchema = seoResolveSchema
  .extend({ page: pageSeoDraftSchema })
  .strict();

export type IPageSeoDraft = z.infer<typeof pageSeoDraftSchema>;
export type ISeoPreviewProps =
  | { url: string; metadata: Partial<IMetadata>; page?: never }
  | { url: string; page: IPageSeoDraft; metadata?: never };
