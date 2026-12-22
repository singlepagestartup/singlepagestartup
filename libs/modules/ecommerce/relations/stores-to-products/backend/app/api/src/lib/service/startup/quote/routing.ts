import {
  createDeliveryRouting,
  GeoapifyRouting as ParentGeoapifyRouting,
  QuoteRoutes as ParentQuoteRoutes,
} from "../../singlepage/quote/routing";
export * from "../../singlepage/quote/routing";

export class GeoapifyRouting extends ParentGeoapifyRouting {}
export class QuoteRoutes extends ParentQuoteRoutes {}

export const deliveryRouting = createDeliveryRouting(GeoapifyRouting);
