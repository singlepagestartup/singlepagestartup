import type {
  IStoreTaskOffer,
  IStoreTaskProduct,
} from "@sps/rbac/models/subject/sdk/model";
import { getStoreOffersForProduct } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type { Service as Subject } from "../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async assertOffer(storeId: string, offerId: string) {
    const offer =
      await this.subject.modules.ecommerce.storesToProducts.findById({
        id: offerId,
      });
    if (!offer || offer.storeId !== storeId)
      throw new Error("Not Found error. Offer is unavailable in this store");
  }

  async catalogue(storeId: string, includeHidden: boolean) {
    const ecommerce = this.subject.modules.ecommerce;
    const variants = includeHidden ? ["default", "hidden"] : ["default"];
    const offers = await ecommerce.storesToProducts.find({
      params: {
        filters: {
          and: [
            { column: "storeId", method: "eq", value: storeId },
            { column: "variant", method: "inArray", value: variants },
          ],
        },
      },
    });
    const offersByProduct = new Map<string, typeof offers>();
    for (const offer of offers) {
      const productOffers = offersByProduct.get(offer.productId) ?? [];
      productOffers.push(offer);
      offersByProduct.set(offer.productId, productOffers);
    }
    const productIds = [...offersByProduct.keys()];
    const products = productIds.length
      ? await ecommerce.product.find({
          params: {
            filters: {
              and: [
                { column: "id", method: "inArray", value: productIds },
                { column: "variant", method: "eq", value: "default" },
              ],
            },
          },
        })
      : [];
    const workspaceOffers: IStoreTaskOffer[] = [];
    const selectableProducts: IStoreTaskProduct[] = [];
    for (const product of products) {
      const title =
        product.title?.ru || product.title?.en || product.adminTitle;
      const productOffers = offersByProduct.get(product.id) ?? [];
      if (
        productOffers.some(
          ({ settings }) => settings?.closedForNewOrders !== true,
        )
      ) {
        selectableProducts.push({ id: product.id, title });
      }
      const eligible = getStoreOffersForProduct({
        offers: productOffers,
        product,
        storeId,
      });
      for (const offer of eligible) {
        workspaceOffers.push({
          id: offer.id,
          productId: product.id,
          title,
          kind: product.kind === "service" ? "service" : "physical",
          workPaymentMode:
            product.type === "one_off"
              ? offer.settings?.workPaymentMode
              : undefined,
        });
      }
    }
    return { offers: workspaceOffers, products: selectableProducts };
  }
}
