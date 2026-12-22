import { memo } from "react";
import { Component as CollectionSkeleton } from "./Skeleton";
import { Component as EcommerceModuleProduct } from "@sps/ecommerce/models/product/frontend/component";
import { Component as WidgetsToEcommerceModuleWidgets } from "@sps/rbac/relations/widgets-to-ecommerce-module-widgets/frontend/component";
import { Component as EcommerceModuleWidgetsToProducts } from "@sps/ecommerce/relations/widgets-to-products/frontend/component";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import type { IContentProps, IProductRowProps } from "./interface";

const ProductRow = memo(function ProductRow(props: IProductRowProps) {
  return (
    <Subject
      isServer={false}
      variant="me-ecommerce-module-product-card-default"
      ecommerceModuleProduct={props.ecommerceModuleProduct}
      language={props.language}
    />
  );
});

export function Component(props: IContentProps) {
  const unavailable = (
    <p role="alert" className="p-6 text-sm text-muted-foreground">
      {props.language === "ru"
        ? "Каталог временно недоступен."
        : "The catalog is currently unavailable."}
    </p>
  );
  const empty = (
    <p
      role="status"
      className="col-span-full rounded-2xl border border-dashed border-border p-6 text-sm text-muted-foreground"
    >
      {props.language === "ru" ? "Товаров пока нет." : "No products yet."}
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
              ) : links.length === 0 ? (
                empty
              ) : links.some((link) => !link.productId) ? (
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
                  {({ data: products }) =>
                    products === undefined ? (
                      <CollectionSkeleton language={props.language} />
                    ) : (
                      <div
                        data-module="rbac"
                        data-relation="widgets-to-ecommerce-module-widgets"
                        data-id={owners[0].id}
                        data-variant="default"
                        className="grid items-stretch gap-5 sm:grid-cols-2 xl:grid-cols-3"
                      >
                        {links.map((link) => {
                          const product = products.find(
                            (candidate) => candidate.id === link.productId,
                          );
                          return product ? (
                            <div
                              key={link.id}
                              data-module="ecommerce"
                              data-relation="widgets-to-products"
                              data-id={link.id}
                              data-variant="default"
                              className="contents"
                            >
                              <ProductRow
                                ecommerceModuleProduct={product}
                                language={props.language}
                              />
                            </div>
                          ) : (
                            <div key={link.id}>{unavailable}</div>
                          );
                        })}
                      </div>
                    )
                  }
                </EcommerceModuleProduct>
              )
            }
          </EcommerceModuleWidgetsToProducts>
        )
      }
    </WidgetsToEcommerceModuleWidgets>
  );
}
