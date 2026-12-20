import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { Component as EcommerceModuleProduct } from "@sps/ecommerce/models/product/frontend/component";
import { ServiceFrame } from "../ServiceFrame";
import { ServiceOffers } from "../ServiceOffers";
import { ServicePrice } from "../service-price";
import type { IComponentPropsExtended } from "./interface";

export function Component({
  data,
  variant,
  isServer,
  language,
  ecommerceModuleProductSlug,
}: IComponentPropsExtended) {
  if (!ecommerceModuleProductSlug) {
    return (
      <ServiceFrame
        variant={variant}
        widget={data}
        isServer={isServer}
        language={language}
      />
    );
  }
  return (
    <ServiceOffers
      language={language}
      isServer={isServer}
      ecommerceModuleProductSlug={ecommerceModuleProductSlug}
    >
      {([entry], store) => {
        if (!entry || !store) {
          return (
            <ServiceFrame
              variant={variant}
              widget={data}
              isServer={isServer}
              language={language}
            />
          );
        }
        const { product, offer } = entry;
        return (
          <ServiceFrame
            variant={variant}
            widget={data}
            isServer={isServer}
            language={language}
            slots={{
              heading:
                product.title?.[language] || product.title?.en || product.slug,
              summary:
                product.shortDescription?.[language] ||
                product.shortDescription?.en,
              description:
                product.description?.[language] || product.description?.en,
              media: (
                <EcommerceModuleProduct
                  isServer={isServer}
                  variant="gallery"
                  dataSource="props"
                  data={product}
                  language={language}
                />
              ),
              price: (
                <ServicePrice
                  ecommerceModuleProduct={product}
                  ecommerceModuleOffer={offer}
                  language={language}
                  showPaymentTiming
                  tariffInBooking
                />
              ),
            }}
          >
            <Subject
              isServer={false}
              variant="me-ecommerce-module-product-cart-default"
              withOneStepCheckout
              openServiceDiscussionOnSubmit
              language={language}
              ecommerceModuleProduct={product}
              ecommerceModuleStore={store}
              ecommerceModuleOfferId={offer.id}
            />
          </ServiceFrame>
        );
      }}
    </ServiceOffers>
  );
}
