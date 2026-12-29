import { z } from "zod";

export const storeListSchema = z.object({
  storeSlug: z.string().min(1).optional(),
  tasks: z.boolean().optional(),
});

export const storePageSchema = z.object({
  storeId: z.uuid(),
  offset: z.coerce.number().int().nonnegative().default(0),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  search: z.string().trim().max(180).optional(),
});

export interface IStorePageQuery {
  storeId: string;
  offset?: number;
  limit?: number;
  search?: string;
}

export interface IStoreMembership {
  id: string;
  title: string;
  slug: string;
  variants: string[];
}

export interface IStoreListItem extends IStoreMembership {
  productCount: number;
  employeeCount: number;
}

export interface IStoreProductCount {
  count: number;
}

export interface IStoreOrderCount {
  count: number;
}

export interface IStoreCrmModuleTaskCount {
  count: number;
}

export interface IStoreQuery extends z.input<typeof storeListSchema> {}
