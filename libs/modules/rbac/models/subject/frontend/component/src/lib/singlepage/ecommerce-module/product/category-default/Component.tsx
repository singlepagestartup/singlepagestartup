import { Component as EcommerceModuleCategory } from "@sps/ecommerce/models/category/frontend/component";
import { Component as EcommerceModuleCategoriesToProducts } from "@sps/ecommerce/relations/categories-to-products/frontend/component";
import { twMerge } from "tailwind-merge";
import type { IComponentProps } from "./interface";
export function Component(props: IComponentProps) {
  if (!props.ecommerceModuleProductId) return null;
  return (
    <EcommerceModuleCategoriesToProducts
      language={props.language}
      isServer={props.isServer}
      variant="find"
      apiProps={{
        params: {
          filters: {
            and: [
              {
                column: "productId",
                method: "eq",
                value: props.ecommerceModuleProductId,
              },
            ],
          },
        },
      }}
    >
      {({ data: categoriesToProducts }) => {
        if (!categoriesToProducts?.length) {
          return null;
        }
        return (
          <div className={twMerge("flex flex-wrap gap-2", props.className)}>
            {categoriesToProducts?.map((categoryToProduct) => {
              return (
                <EcommerceModuleCategory
                  language={props.language}
                  key={categoryToProduct.id}
                  isServer={props.isServer}
                  variant="find"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "id",
                            method: "eq",
                            value: categoryToProduct.categoryId,
                          },
                        ],
                      },
                    },
                  }}
                >
                  {({ data: categories }) => {
                    return categories?.map((category) => {
                      return (
                        <div
                          key={category.id}
                          data-module="ecommerce"
                          data-relation="categories-to-products"
                          data-id={categoryToProduct.id}
                          data-variant={categoryToProduct.variant}
                          className="contents"
                        >
                          <EcommerceModuleCategory
                            isServer={props.isServer}
                            variant="button-default"
                            dataSource="props"
                            data={category}
                            language={props.language}
                          />
                        </div>
                      );
                    });
                  }}
                </EcommerceModuleCategory>
              );
            })}
          </div>
        );
      }}
    </EcommerceModuleCategoriesToProducts>
  );
}
