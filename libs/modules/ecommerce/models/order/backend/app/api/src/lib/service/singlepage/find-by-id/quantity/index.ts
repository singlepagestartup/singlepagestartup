import { RBAC_SECRET_KEY } from "@sps/shared-utils";
import { Service as OrdersToProductsService } from "@sps/ecommerce/relations/orders-to-products/backend/app/api/src/lib/service";

export interface IExecuteProps {
  id: string;
}

export class Service {
  ordersToProducts: OrdersToProductsService;

  constructor(ordersToProducts: OrdersToProductsService) {
    this.ordersToProducts = ordersToProducts;
  }

  async execute(props: IExecuteProps) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is not defined");
    }

    const orderToProducts = await this.ordersToProducts.findSelection({
      params: {
        filters: {
          and: [
            {
              column: "orderId",
              method: "eq",
              value: props.id,
            },
          ],
        },
      },
    });

    if (!orderToProducts?.length) {
      throw new Error("Not Found error. Order does not have any products");
    }

    const primary = orderToProducts.filter((line) => !line.parentLineId);
    // A single unit contributes one to the badge for either kind of offer.
    const productIds = new Set<string>();
    for (const line of primary) {
      if (line.quantity !== 1 && line.offerId) productIds.add(line.productId);
    }
    const products = productIds.size
      ? await this.ordersToProducts.module.product.find({
          params: {
            filters: {
              and: [
                { column: "id", method: "inArray", value: [...productIds] },
              ],
            },
          },
        })
      : [];
    const depositIds = new Set(
      products
        .filter((product) => product.kind === "deposit")
        .map((product) => product.id),
    );
    return primary.reduce((total, line) => {
      const deposit = line.offerId && depositIds.has(line.productId);
      return total + (deposit ? 1 : line.quantity);
    }, 0);
  }
}
