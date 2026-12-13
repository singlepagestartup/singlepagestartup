import type {
  IContentChildRef,
  IContentModel,
  IContentReadContext,
} from "@sps/shared-backend-api";
import { storefrontStorePath } from "@sps/ecommerce/models/store/sdk/model";
import { api } from "@sps/ecommerce/models/store/sdk/server";

const source = "ecommerce/models/store";
const storefront = {
  fields: { title: 1, titleFallbackField: "slug" },
  card: {
    link: { path: storefrontStorePath, titleFallbackField: "slug" },
    paragraphs: ["description"],
  },
} as const;

export async function storefrontStores(
  context: IContentReadContext,
): Promise<IContentChildRef[]> {
  const rows = await context.find(api.find, {
    module: "ecommerce",
    params: { orderBy: { and: [{ column: "id", method: "asc" }] } },
    variants: ["default", "primary", "delivery", "service"],
    limit: 30,
  });
  return rows.map(({ id }) => ({ source, id, view: "card" }));
}

export const content = {
  api,
  requireExactRead: true,
  routeSource: "ecommerce.stores",
  variants: {
    default: storefront,
    primary: storefront,
    delivery: storefront,
    service: storefront,
  },
} satisfies IContentModel;
