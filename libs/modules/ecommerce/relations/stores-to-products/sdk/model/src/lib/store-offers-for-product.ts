import type { IModel as IProduct } from "@sps/ecommerce/models/product/sdk/model";
import type { IModel } from "./index";

export interface IGetStoreOffersForProductInput {
  offers: readonly IModel[];
  product: Pick<IProduct, "id" | "kind">;
  storeId?: IModel["storeId"];
}

export interface ISelectStoreOfferForProductInput extends IGetStoreOffersForProductInput {
  offerId?: IModel["id"];
  existingOrder?: boolean;
}

export function isOpenStandaloneStoreOffer(settings: unknown): boolean {
  return (
    typeof settings === "object" &&
    settings !== null &&
    "standalone" in settings &&
    settings.standalone === true &&
    (!("closedForNewOrders" in settings) || !settings.closedForNewOrders)
  );
}

function canUseStoreOfferForOrder(
  offer: IModel,
  {
    product,
    storeId,
  }: Pick<IGetStoreOffersForProductInput, "product" | "storeId">,
  existingOrder = false,
) {
  return (
    Boolean(product.id) &&
    offer.productId === product.id &&
    offer.variant === "default" &&
    (existingOrder || offer.settings?.closedForNewOrders !== true) &&
    (!storeId || offer.storeId === storeId) &&
    (product.kind !== "service" || offer.settings?.standalone === true)
  );
}

/** Offers available for a new order, earliest first. */
export function getStoreOffersForProduct({
  offers,
  product,
  storeId,
}: IGetStoreOffersForProductInput): IModel[] {
  return offers
    .filter((offer) => canUseStoreOfferForOrder(offer, { product, storeId }))
    .sort((left, right) => {
      const leftTime =
        left.createdAt instanceof Date
          ? left.createdAt.getTime()
          : Date.parse(left.createdAt);
      const rightTime =
        right.createdAt instanceof Date
          ? right.createdAt.getTime()
          : Date.parse(right.createdAt);
      const leftOrder = Number.isFinite(leftTime) ? leftTime : Infinity;
      const rightOrder = Number.isFinite(rightTime) ? rightTime : Infinity;
      if (leftOrder !== rightOrder) {
        return leftOrder < rightOrder ? -1 : 1;
      }
      return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
    });
}

/** Use the requested offer when eligible, or the earliest eligible offer when no ID is given. */
export function selectStoreOfferForProduct({
  offerId,
  existingOrder,
  ...input
}: ISelectStoreOfferForProductInput): IModel | undefined {
  if (offerId) {
    return input.offers.find(
      (offer) =>
        offer.id === offerId &&
        canUseStoreOfferForOrder(offer, input, existingOrder),
    );
  }
  return getStoreOffersForProduct(input)[0];
}
