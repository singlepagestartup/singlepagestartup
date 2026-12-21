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
    const offerIds = new Set<string>();
    for (const line of primary) {
      if (line.quantity !== 1 && line.offerId) offerIds.add(line.offerId);
    }
    const offers = offerIds.size
      ? await this.ordersToProducts.offers.find({
          params: {
            filters: {
              and: [{ column: "id", method: "inArray", value: [...offerIds] }],
            },
          },
        })
      : [];
    const depositIds = new Set(
      offers
        .filter((offer) => offer.settings?.walletDeposit === true)
        .map((offer) => offer.id),
    );
    return primary.reduce((total, line) => {
      const deposit = line.offerId && depositIds.has(line.offerId);
      return total + (deposit ? 1 : line.quantity);
    }, 0);
  }
}
