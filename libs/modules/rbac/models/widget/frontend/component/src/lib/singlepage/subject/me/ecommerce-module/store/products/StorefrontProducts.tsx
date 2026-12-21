"use client";

import { Component as EcommerceModuleProduct } from "@sps/ecommerce/models/product/frontend/component";
import { Component as EcommerceModuleStoresToProducts } from "@sps/ecommerce/relations/stores-to-products/frontend/component";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { Placements } from "@sps/shared-frontend-components/singlepage/default/Placements";
import { useState } from "react";
import {
  secondaryClass,
  storeList,
} from "../../../../../subject-me-crm-module-store-workspace/primitives";
import type { IStoreSectionContentProps } from "../StoreSection";

export function StorefrontProducts({
  ecommerceModuleStore,
  language,
}: Pick<IStoreSectionContentProps, "ecommerceModuleStore" | "language">) {
  const ru = language === "ru";
  const pageSize = 20;
  const [offset, setOffset] = useState(0);
  return (
    <section
      className={storeList.panel}
      aria-labelledby="storefront-products-title"
    >
      <h1 id="storefront-products-title" className={storeList.title}>
        {ru ? "Товары магазина" : "Store products"}
      </h1>
      <EcommerceModuleStoresToProducts
        language={language}
        isServer={false}
        variant="find"
        apiProps={{
          params: {
            offset,
            limit: pageSize + 1,
            orderBy: { and: [{ column: "id", method: "asc" }] },
            filters: {
              and: [
                { column: "variant", method: "eq", value: "default" },
                {
                  column: "storeId",
                  method: "eq",
                  value: ecommerceModuleStore.id,
                },
              ],
            },
          },
        }}
      >
        {({ data }) => {
          const offers = data?.slice(0, pageSize) ?? [];
          const ids = [...new Set(offers.map(({ productId }) => productId))];
          const hasNext = (data?.length ?? 0) > pageSize;
          return (
            <>
              <div className="grid gap-4 lg:grid-cols-2">
                {ids.map((productId) => (
                  <EcommerceModuleProduct
                    language={language}
                    key={productId}
                    isServer={false}
                    variant="find"
                    apiProps={{
                      params: {
                        filters: {
                          and: [
                            { column: "id", method: "eq", value: productId },
                          ],
                        },
                      },
                    }}
                  >
                    {({ data: products }) =>
                      products?.map((product) => (
                        <Placements
                          key={product.id}
                          module="ecommerce"
                          relation="stores-to-products"
                          variant="default"
                          ids={offers
                            .filter((offer) => offer.productId === product.id)
                            .map((offer) => offer.id)}
                        >
                          <Subject
                            isServer={false}
                            variant="me-ecommerce-module-product-card-default"
                            ecommerceModuleProduct={product}
                            ecommerceModuleStore={ecommerceModuleStore}
                            language={language}
                          />
                        </Placements>
                      ))
                    }
                  </EcommerceModuleProduct>
                ))}
              </div>
              {!ids.length && (
                <p className="text-sm text-muted-foreground">
                  {ru ? "Товары не найдены." : "No products found."}
                </p>
              )}
              {(offset > 0 || hasNext) && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={secondaryClass}
                    disabled={offset === 0}
                    onClick={() => setOffset((value) => value - pageSize)}
                  >
                    {ru ? "Предыдущая страница" : "Previous page"}
                  </button>
                  <button
                    type="button"
                    className={secondaryClass}
                    disabled={!hasNext}
                    onClick={() => setOffset((value) => value + pageSize)}
                  >
                    {ru ? "Следующая страница" : "Next page"}
                  </button>
                </div>
              )}
            </>
          );
        }}
      </EcommerceModuleStoresToProducts>
    </section>
  );
}
