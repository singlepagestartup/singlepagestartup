import { ServiceCard } from "@sps/website-builder/models/widget/frontend/component";
import { storefrontProductPath } from "@sps/ecommerce/models/product/sdk/model";
import { ServiceFrame } from "../ServiceFrame";
import { ServiceOffers } from "../ServiceOffers";
import { ServicePrice } from "../service-price";
import type { IComponentPropsExtended } from "./interface";

export function Component({
  data,
  variant,
  isServer,
  language,
  ecommerceModuleProductListPath = storefrontProductPath,
}: IComponentPropsExtended) {
  return (
    <ServiceOffers language={language} isServer={isServer}>
      {(entries) => (
        <ServiceFrame
          variant={variant}
          widget={data}
          isServer={isServer}
          language={language}
        >
          {entries.length
            ? entries.map(({ product, offer }) => (
                <div
                  key={offer.id}
                  data-module="ecommerce"
                  data-relation="stores-to-products"
                  data-id={offer.id}
                  data-variant="default"
                  className="contents"
                >
                  <div
                    data-module="ecommerce"
                    data-model="product"
                    data-id={product.id}
                    data-variant="default"
                    className="contents"
                  >
                    <ServiceCard
                      title={
                        product.title?.[language] ||
                        product.title?.en ||
                        product.slug
                      }
                      summary={
                        product.shortDescription?.[language] ||
                        product.shortDescription?.en
                      }
                      href={`/${language}${ecommerceModuleProductListPath.replace(/\/$/, "")}/${encodeURIComponent(product.slug)}`}
                      language={language}
                      price={
                        <ServicePrice
                          ecommerceModuleProduct={product}
                          ecommerceModuleOffer={offer}
                          language={language}
                        />
                      }
                    />
                  </div>
                </div>
              ))
            : undefined}
        </ServiceFrame>
      )}
    </ServiceOffers>
  );
}
