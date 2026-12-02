import { Component as CollectionSkeleton } from "./Skeleton";
import { notFound } from "next/navigation";
import { Component as EcommerceModuleProduct } from "@sps/ecommerce/models/product/frontend/component";
import {
  Component as Subject,
  ProductWithOfferPrice,
} from "@sps/rbac/models/subject/frontend/component";
import { CardContent, CardHeader } from "@sps/shared-ui-shadcn";
import { IContentProps } from "./interface";
export function Component(props: IContentProps) {
  const data = props.ecommerceModuleProductSlug;
  if (!data) return null;
  return (
    <EcommerceModuleProduct
      language={props.language}
      isServer={props.isServer}
      variant="find"
      skeleton={<CollectionSkeleton language={props.language} />}
      apiProps={{
        params: {
          filters: {
            and: [
              {
                column: "slug",
                method: "eq",
                value: data,
              },
            ],
          },
        },
      }}
    >
      {({ data: products }) => {
        if (products?.length === 0) notFound();
        return products?.map((product) => {
          return (
            <ProductWithOfferPrice
              key={product.id}
              isServer={props.isServer}
              variant="overview-default"
              product={product}
              language={props.language}
              topSlot={
                <CardHeader className="pb-0">
                  <Subject
                    isServer={props.isServer}
                    language={props.language}
                    variant="ecommerce-module-product-category-default"
                    ecommerceModuleProductId={product.id}
                  />
                </CardHeader>
              }
              middleSlot={
                <CardContent>
                  <Subject
                    isServer={props.isServer}
                    language={props.language}
                    variant="ecommerce-module-product-profile-default"
                    ecommerceModuleProductId={product.id}
                  />
                </CardContent>
              }
            >
              <div className="flex w-full flex-col gap-4">
                <Subject
                  isServer={false}
                  variant="me-ecommerce-module-product-cart-default"
                  withOneStepCheckout
                  ecommerceModuleProduct={product}
                  language={props.language}
                />
              </div>
            </ProductWithOfferPrice>
          );
        });
      }}
    </EcommerceModuleProduct>
  );
}
