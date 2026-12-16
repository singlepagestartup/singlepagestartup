import { Component as EcommerceModuleStore } from "@sps/ecommerce/models/store/frontend/component";
import { ServicePaymentTiming } from "@sps/website-builder/models/widget/frontend/component";
import { ServiceTokenPrice } from "./ClientComponent";
import type { IServicePriceProps } from "./interface";

export function ServicePrice({
  ecommerceModuleProduct,
  ecommerceModuleOffer,
  language,
  showPaymentTiming,
  tariffInBooking,
}: IServicePriceProps) {
  return (
    <EcommerceModuleStore
      isServer={false}
      variant="product-price-default"
      product={ecommerceModuleProduct}
      storeId={ecommerceModuleOffer.storeId}
      offerId={ecommerceModuleOffer.id}
      language={language}
      workPriceSlot={
        <>
          {!tariffInBooking && (
            <ServiceTokenPrice
              ecommerceModuleOfferId={ecommerceModuleOffer.id}
              ecommerceModuleStoreId={ecommerceModuleOffer.storeId}
              ecommerceModuleProductId={ecommerceModuleProduct.id}
              language={language}
            />
          )}
          {showPaymentTiming && (
            <ServicePaymentTiming
              language={language}
              workMetered
              fixedResult={false}
            />
          )}
        </>
      }
      fixedPriceNoteSlot={
        showPaymentTiming && (
          <ServicePaymentTiming
            language={language}
            workMetered={false}
            fixedResult={Boolean(
              ecommerceModuleOffer.settings?.workPaymentMode === "fixed-result",
            )}
          />
        )
      }
      readOnly
    />
  );
}
