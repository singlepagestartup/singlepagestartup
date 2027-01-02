import { Component as EcommerceModuleProduct } from "@sps/ecommerce/models/product/frontend/component";
import { Component as EcommerceModuleStore } from "@sps/ecommerce/models/store/frontend/component";
import { OfferPrice, OfferPriceProvider } from "./OfferPrice";
import type { IProductWithOfferPriceProps } from "./interface";

export function ProductWithOfferPrice(props: IProductWithOfferPriceProps) {
  const product = (
    <EcommerceModuleProduct
      variant={props.variant}
      isServer={props.isServer}
      language={props.language}
      dataSource="props"
      data={props.product}
      topSlot={props.topSlot}
      middleSlot={props.middleSlot}
      priceSlot={
        <OfferPrice
          product={props.product}
          storeId={props.storeId}
          language={props.language}
        >
          <EcommerceModuleStore
            isServer={false}
            variant="product-price-default"
            product={props.product}
            storeId={props.storeId}
            language={props.language}
            readOnly
          />
        </OfferPrice>
      }
    >
      {!props.offerDetailsLabel && props.children}
    </EcommerceModuleProduct>
  );
  return (
    <OfferPriceProvider key={`${props.product.id}:${props.storeId ?? ""}`}>
      {props.offerDetailsLabel ? (
        <>
          {props.children}
          <details className="mt-6 max-w-3xl text-sm">
            <summary className="min-h-11 w-fit cursor-pointer rounded-xl py-3 font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2">
              {props.offerDetailsLabel}
            </summary>
            {product}
          </details>
        </>
      ) : (
        product
      )}
    </OfferPriceProvider>
  );
}
