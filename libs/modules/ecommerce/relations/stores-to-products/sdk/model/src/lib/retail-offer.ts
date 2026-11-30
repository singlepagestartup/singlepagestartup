/** @deprecated Import from the stores-to-products SDK or from ./store-offers-for-product. */
export {
  getStoreOffersForProduct as getEligibleRetailOffers,
  selectStoreOfferForProduct as selectRetailOffer,
  type IGetStoreOffersForProductInput as IEligibleRetailOffersInput,
  type ISelectStoreOfferForProductInput as ISelectRetailOfferInput,
} from "./store-offers-for-product";
export { offerUsesOrderDiscussion } from "./settings";
