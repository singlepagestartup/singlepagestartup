import type {
  IContentChildRef,
  IContentReadContext,
  IContentRecord,
} from "@sps/shared-backend-api";
import { api as productApi } from "@sps/ecommerce/models/product/sdk/server";
import { api as ecommerceWidgetApi } from "@sps/ecommerce/models/widget/sdk/server";
import { api as productLinksApi } from "@sps/ecommerce/relations/widgets-to-products/sdk/server";
import { api as ecommerceWidgetLinksApi } from "@sps/rbac/relations/widgets-to-ecommerce-module-widgets/sdk/server";

export async function walletTopups(
  context: IContentReadContext,
  widget: IContentRecord,
): Promise<IContentChildRef[]> {
  const [owner, duplicate] = await context.find(ecommerceWidgetLinksApi.find, {
    module: "rbac",
    params: {
      filters: {
        and: [{ column: "widgetId", method: "eq", value: widget.id }],
      },
    },
    variants: ["default"],
    limit: 2,
  });
  if (
    !owner ||
    duplicate ||
    owner.widgetId !== widget.id ||
    typeof owner.ecommerceModuleWidgetId !== "string"
  ) {
    return [];
  }
  const widgetId = owner.ecommerceModuleWidgetId;
  const [catalogue] = await context.find(ecommerceWidgetApi.find, {
    module: "ecommerce",
    params: {
      filters: { and: [{ column: "id", method: "eq", value: widgetId }] },
    },
    variants: ["product-list-default"],
    limit: 1,
  });
  if (catalogue?.id !== widgetId) {
    return [];
  }
  const links = await context.find(productLinksApi.find, {
    module: "ecommerce",
    params: {
      filters: { and: [{ column: "widgetId", method: "eq", value: widgetId }] },
      orderBy: {
        and: [
          { column: "orderIndex", method: "asc" },
          { column: "id", method: "asc" },
        ],
      },
    },
    variants: ["default"],
    limit: 30,
  });
  const ids = links.flatMap((link) => {
    if (link.widgetId === widgetId && typeof link.productId === "string") {
      return [link.productId];
    }
    return [];
  });
  if (!ids.length || new Set(ids).size !== ids.length) {
    return [];
  }
  const products = await context.find(productApi.find, {
    module: "ecommerce",
    params: {
      filters: {
        and: [
          { column: "id", method: "inArray", value: ids },
          { column: "type", method: "eq", value: "one_off" },
        ],
      },
    },
    variants: ["default", "sold"],
    limit: ids.length,
  });
  const topups = new Set(
    products.filter(({ type }) => type === "one_off").map(({ id }) => id),
  );
  return ids
    .filter((id) => topups.has(id))
    .map((id) => ({
      source: "ecommerce/models/product",
      id,
      view: "card",
    }));
}
