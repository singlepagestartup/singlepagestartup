import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { Component as RbacModuleSubjectsToEcommerceModuleProducts } from "@sps/rbac/relations/subjects-to-ecommerce-module-products/frontend/component";
import { Component as EcommerceModuleProduct } from "@sps/ecommerce/models/product/frontend/component";
import type { IContentProps } from "./interface";
export function Component(props: IContentProps) {
  const slug = props.subjectSlug;
  if (!slug) {
    return <></>;
  }
  return (
    <Subject
      language={props.language}
      isServer={props.isServer}
      variant="find"
      apiProps={{
        params: {
          filters: {
            and: [
              {
                column: "slug",
                method: "eq",
                value: slug,
              },
            ],
          },
        },
      }}
    >
      {({ data }) => {
        return data?.map((subject) => {
          return (
            <RbacModuleSubjectsToEcommerceModuleProducts
              language={props.language}
              key={subject.id}
              isServer={props.isServer}
              variant="find"
              apiProps={{
                params: {
                  filters: {
                    and: [
                      {
                        column: "subjectId",
                        method: "eq",
                        value: subject.id,
                      },
                    ],
                  },
                },
              }}
            >
              {({ data: subjectsToEcommerceModuleProducts }) => {
                return (
                  <div
                    data-module="rbac"
                    data-model="subject"
                    data-id={subject.id}
                    data-variant={subject.variant}
                    className="grid lg:grid-cols-2 gap-4"
                  >
                    {subjectsToEcommerceModuleProducts?.map(
                      (subjectToEcommerceModuleProduct) => {
                        return (
                          <EcommerceModuleProduct
                            language={props.language}
                            key={subjectToEcommerceModuleProduct.id}
                            isServer={props.isServer}
                            variant="find"
                            apiProps={{
                              params: {
                                filters: {
                                  and: [
                                    {
                                      column: "id",
                                      method: "eq",
                                      value:
                                        subjectToEcommerceModuleProduct.ecommerceModuleProductId,
                                    },
                                  ],
                                },
                              },
                            }}
                          >
                            {({ data: products }) => {
                              return products?.map((product) => {
                                return (
                                  <div
                                    key={product.id}
                                    data-module="rbac"
                                    data-relation="subjects-to-ecommerce-module-products"
                                    data-id={subjectToEcommerceModuleProduct.id}
                                    data-variant={
                                      subjectToEcommerceModuleProduct.variant
                                    }
                                    className="contents"
                                  >
                                    <Subject
                                      isServer={false}
                                      variant="me-ecommerce-module-product-card-default"
                                      ecommerceModuleProduct={product}
                                      language={props.language}
                                    />
                                  </div>
                                );
                              });
                            }}
                          </EcommerceModuleProduct>
                        );
                      },
                    )}
                  </div>
                );
              }}
            </RbacModuleSubjectsToEcommerceModuleProducts>
          );
        });
      }}
    </Subject>
  );
}
