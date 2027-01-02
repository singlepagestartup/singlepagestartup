import { memo } from "react";
import { Component as EcommerceModuleProduct } from "@sps/ecommerce/models/product/frontend/component";
import { Component as EcommerceModuleWidgetsToProducts } from "@sps/ecommerce/relations/widgets-to-products/frontend/component";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { Component as WidgetsToEcommerceModuleWidgets } from "@sps/rbac/relations/widgets-to-ecommerce-module-widgets/frontend/component";
import { Component as ClientComponent } from "./ClientComponent";
import { Component as CollectionSkeleton } from "./Skeleton";
import type { IContentProps, IProductCardProps } from "./interface";

const ProductCard = memo(function ProductCard(props: IProductCardProps) {
  return (
    <Subject
      isServer={false}
      variant="me-ecommerce-module-product-card-default"
      offerDetailsLabel={
        props.language === "ru" ? "О предложении банка" : "Bank offer details"
      }
      ecommerceModuleProduct={props.ecommerceModuleProduct}
      language={props.language}
    />
  );
});

export function Component(props: IContentProps) {
  const unavailable = (
    <p
      role="alert"
      className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground"
    >
      {props.language === "ru"
        ? "Пополнение временно недоступно."
        : "Deposits are currently unavailable."}
    </p>
  );
  if (!props.widgetId) return unavailable;

  return (
    <WidgetsToEcommerceModuleWidgets
      language={props.language}
      isServer={props.isServer}
      variant="find"
      apiProps={{
        params: {
          filters: {
            and: [
              { column: "widgetId", method: "eq", value: props.widgetId },
              { column: "variant", method: "eq", value: "default" },
            ],
          },
        },
      }}
    >
      {({ data: owners }) =>
        owners === undefined ? (
          <CollectionSkeleton language={props.language} />
        ) : owners.length !== 1 || !owners[0]?.ecommerceModuleWidgetId ? (
          unavailable
        ) : (
          <EcommerceModuleWidgetsToProducts
            language={props.language}
            isServer={props.isServer}
            variant="find"
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "widgetId",
                      method: "eq",
                      value: owners[0].ecommerceModuleWidgetId,
                    },
                    { column: "variant", method: "eq", value: "default" },
                  ],
                },
                orderBy: {
                  and: [
                    { column: "orderIndex", method: "asc" },
                    { column: "id", method: "asc" },
                  ],
                },
              },
            }}
          >
            {({ data: links }) =>
              links === undefined ? (
                <CollectionSkeleton language={props.language} />
              ) : !links.length ||
                links.some((link) => !link.productId) ||
                new Set(links.map((link) => link.productId)).size !==
                  links.length ? (
                unavailable
              ) : (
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
                            column: "id",
                            method: "inArray",
                            value: links.map((link) => link.productId),
                          },
                        ],
                      },
                    },
                  }}
                >
                  {({ data: products }) => {
                    if (products === undefined)
                      return <CollectionSkeleton language={props.language} />;
                    const ordered = links.flatMap((link) => {
                      const product = products.find(
                        (candidate) => candidate.id === link.productId,
                      );
                      return product ? [{ product, link }] : [];
                    });
                    const topups = ordered.filter(
                      ({ product }) => product.type === "one_off",
                    );
                    if (ordered.length !== links.length || !topups.length)
                      return unavailable;
                    return (
                      <div
                        data-module="rbac"
                        data-relation="widgets-to-ecommerce-module-widgets"
                        data-id={owners[0].id}
                        data-variant="default"
                        className="contents"
                      >
                        <ClientComponent
                          language={props.language}
                          topups={topups.map(({ product, link }) => ({
                            id: product.id,
                            title:
                              product.title?.[props.language] || product.slug,
                            card: (
                              <div
                                key={link.id}
                                data-module="ecommerce"
                                data-relation="widgets-to-products"
                                data-id={link.id}
                                data-variant="default"
                                className="contents"
                              >
                                <ProductCard
                                  ecommerceModuleProduct={product}
                                  language={props.language}
                                />
                              </div>
                            ),
                          }))}
                        />
                      </div>
                    );
                  }}
                </EcommerceModuleProduct>
              )
            }
          </EcommerceModuleWidgetsToProducts>
        )
      }
    </WidgetsToEcommerceModuleWidgets>
  );
}
