import {
  deliveryRouting as parentDeliveryRouting,
  GeoapifyRouting as ParentGeoapifyRouting,
  QuoteRoutes as ParentQuoteRoutes,
  type IDeliveryRouting,
} from "../../singlepage/quote/routing";
export * from "../../singlepage/quote/routing";

export class GeoapifyRouting extends ParentGeoapifyRouting {}
export class QuoteRoutes extends ParentQuoteRoutes {}

const defaultAdapter = new GeoapifyRouting();

export function deliveryRouting(
  adapters: Record<string, IDeliveryRouting> = { geoapify: defaultAdapter },
) {
  return parentDeliveryRouting(adapters);
}
