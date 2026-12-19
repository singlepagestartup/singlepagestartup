import type {
  IContentChildRef,
  IContentReadContext,
  IContentRecord,
} from "@sps/shared-frontend-api";
import { publishOfferPrice } from "@sps/ecommerce/models/store/frontend/markdown/src/lib/singlepage/offer-price";
import { content as ecommerceModuleProductContent } from "@sps/ecommerce/models/product/frontend/markdown";
import { content as ecommerceModuleWidgetContent } from "@sps/ecommerce/models/widget/frontend/markdown";
import { content as ecommerceModuleWidgetsToProductsContent } from "@sps/ecommerce/relations/widgets-to-products/frontend/markdown";
import { content as widgetsToEcommerceModuleWidgetsContent } from "@sps/rbac/relations/widgets-to-ecommerce-module-widgets/frontend/markdown";
import { defaultPlacements } from "./placements";

const catalogueVariant = "product-list-default";
const catalogueSource = "ecommerce/models/widget";
const productSource = "ecommerce/models/product";

export async function walletTopups(
  context: IContentReadContext,
  widget: IContentRecord,
): Promise<IContentChildRef[]> {
  const catalogue = ecommerceModuleWidgetContent.variants[catalogueVariant];
  const productVariants = Object.entries(ecommerceModuleProductContent.variants)
    .filter(([, variant]) => variant.card)
    .map(([name]) => name);
  // This lookup feeds the one-off projection without rendering the catalogue.
  const ownerLink = defaultPlacements(widgetsToEcommerceModuleWidgetsContent, {
    parent: "rbac/models/widget",
    parentKey: "widgetId",
    source: catalogueSource,
    childKey: "ecommerceModuleWidgetId",
  }).some(({ view }) => view === "card");
  const productsLink = defaultPlacements(
    ecommerceModuleWidgetsToProductsContent,
    {
      parent: catalogueSource,
      parentKey: "widgetId",
      source: productSource,
      childKey: "productId",
    },
  ).some(
    ({ parentVariants, parentView, view }) =>
      (!parentVariants || parentVariants.includes(catalogueVariant)) &&
      (parentView === "all" || parentView === "card") &&
      view === "card",
  );
  if (
    !ownerLink ||
    !productsLink ||
    !widgetsToEcommerceModuleWidgetsContent.api ||
    !ecommerceModuleWidgetsToProductsContent.api ||
    !ecommerceModuleWidgetContent.api ||
    !catalogue?.card ||
    catalogue.leaf ||
    !ecommerceModuleProductContent.api ||
    !productVariants.length
  ) {
    return [];
  }

  const [owner, duplicate] = await context.find(
    widgetsToEcommerceModuleWidgetsContent.api.find,
    {
      module: "rbac",
      params: {
        filters: {
          and: [
            { column: "widgetId", method: "eq", value: widget.id },
            { column: "variant", method: "eq", value: "default" },
          ],
        },
      },
      variants: ["default"],
      limit: 2,
    },
  );
  if (
    !owner ||
    duplicate ||
    owner.widgetId !== widget.id ||
    typeof owner.ecommerceModuleWidgetId !== "string"
  ) {
    return [];
  }
  const widgetId = owner.ecommerceModuleWidgetId;
  const [catalogueRow] = await context.find(
    ecommerceModuleWidgetContent.api.find,
    {
      module: "ecommerce",
      params: {
        filters: { and: [{ column: "id", method: "eq", value: widgetId }] },
      },
      variants: [catalogueVariant],
      limit: 1,
    },
  );
  if (
    catalogueRow?.id !== widgetId ||
    catalogue.visible?.(catalogueRow) === false
  ) {
    return [];
  }
  const links = await context.find(
    ecommerceModuleWidgetsToProductsContent.api.find,
    {
      module: "ecommerce",
      params: {
        filters: {
          and: [
            { column: "widgetId", method: "eq", value: widgetId },
            { column: "variant", method: "eq", value: "default" },
          ],
        },
        orderBy: {
          and: [
            { column: "orderIndex", method: "asc" },
            { column: "id", method: "asc" },
          ],
        },
      },
      variants: ["default"],
      limit: 30,
    },
  );
  const ids = links.flatMap((link) => {
    if (link.widgetId === widgetId && typeof link.productId === "string") {
      return [link.productId];
    }
    return [];
  });
  if (!ids.length || new Set(ids).size !== ids.length) {
    return [];
  }
  const products = await context.find(ecommerceModuleProductContent.api.find, {
    module: "ecommerce",
    params: {
      filters: {
        and: [
          { column: "id", method: "inArray", value: ids },
          { column: "type", method: "eq", value: "one_off" },
        ],
      },
    },
    variants: productVariants,
    limit: ids.length,
  });
  const topups = new Set(
    products
      .filter(
        (row) =>
          row.type === "one_off" &&
          productVariants.includes(row.variant) &&
          ecommerceModuleProductContent.variants[row.variant]?.visible?.(
            row,
          ) !== false,
      )
      .map(({ id }) => id),
  );
  return ids
    .filter((id) => topups.has(id))
    .map((id) => ({
      source: productSource,
      id,
      view: "card",
      project: publishOfferPrice,
    }));
}
