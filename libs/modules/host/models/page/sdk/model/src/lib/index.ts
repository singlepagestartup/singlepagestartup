import type { ISelectSchema } from "@sps/host/models/page/backend/repository/database";
export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/host/models/page/backend/repository/database";
import {
  type IRouteParams,
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const route = "/api/host/pages";
export const variants = ["hidden", "default", "noindex"];
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;

/** Computed routing response; routeParams is not stored on the Page table. */
export interface IResolvedPage extends ISelectSchema {
  routeParams: IRouteParams;
}

/** A concrete public URL with its owning Page's presentation/indexing policy. */
export interface IPageUrl {
  url: string;
  pageId: string;
  variant: ISelectSchema["variant"];
  /** Locales verified by the Page's public content requirement, when enabled. */
  languages?: string[];
}

export * from "./seo";
export * from "./content";
export * from "./search";
export * from "./indexing";
