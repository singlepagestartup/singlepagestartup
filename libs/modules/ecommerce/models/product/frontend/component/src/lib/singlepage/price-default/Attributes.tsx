import type {
  IComponentPropsExtended,
  IPriceAttributeProps,
} from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Placements } from "@sps/shared-frontend-components/singlepage/default/Placements";
import { Component as ProductsToAttributes } from "@sps/ecommerce/relations/products-to-attributes/frontend/component";
import { Component as AttributeKeysToAttributes } from "@sps/ecommerce/relations/attribute-keys-to-attributes/frontend/component";
import { Component as AttributeKey } from "@sps/ecommerce/models/attribute-key/frontend/component";
import { Component as Attribute } from "@sps/ecommerce/models/attribute/frontend/component";
import { Component as AttributesToBillingModuleCurrencies } from "@sps/ecommerce/relations/attributes-to-billing-module-currencies/frontend/component";

export function Component(props: IComponentPropsExtended) {
  const { billingModuleCurrencyId } = props;
  return (
    <div
      data-module="ecommerce"
      data-model="product"
      data-id={props.data?.id}
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    >
      <div className="flex flex-col gap-3">
        <ProductsToAttributes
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
                    value: props.data.id,
                  },
                ],
              },
            },
          }}
        >
          {({ data: productsToAttributes }) => {
            if (!billingModuleCurrencyId || !productsToAttributes?.length) {
              return;
            }

            return (
              <Attribute
                language={props.language}
                isServer={props.isServer}
                variant="find"
                apiProps={{
                  params: {
                    filters: {
                      and: [
                        {
                          column: "id",
                          method: "inArray",
                          value: productsToAttributes.map(
                            (productToAttribute) =>
                              productToAttribute.attributeId,
                          ),
                        },
                      ],
                    },
                  },
                }}
              >
                {({ data: attributes }) => {
                  return attributes?.map((attribute) => {
                    return (
                      <Placements
                        key={attribute.id}
                        module="ecommerce"
                        relation="products-to-attributes"
                        ids={productsToAttributes
                          .filter((link) => link.attributeId === attribute.id)
                          .map((link) => link.id)}
                        variant={props.variant}
                      >
                        <PriceAttribute
                          attribute={attribute}
                          language={props.language}
                          isServer={props.isServer}
                          variant={props.variant}
                          billingModuleCurrencyId={billingModuleCurrencyId}
                        />
                      </Placements>
                    );
                  });
                }}
              </Attribute>
            );
          }}
        </ProductsToAttributes>
      </div>
    </div>
  );
}

function PriceAttribute({
  attribute,
  language,
  isServer,
  variant,
  billingModuleCurrencyId,
}: IPriceAttributeProps) {
  return (
    <AttributesToBillingModuleCurrencies
      language={language}
      isServer={isServer}
      variant="find"
      apiProps={{
        params: {
          filters: {
            and: [
              { column: "attributeId", method: "eq", value: attribute.id },
              {
                column: "billingModuleCurrencyId",
                method: "eq",
                value: billingModuleCurrencyId,
              },
            ],
          },
        },
      }}
    >
      {({ data: currencyLinks }) =>
        currencyLinks?.map((currencyLink) => (
          <AttributeKeysToAttributes
            key={currencyLink.id}
            language={language}
            isServer={isServer}
            variant="find"
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "attributeId",
                      method: "eq",
                      value: attribute.id,
                    },
                  ],
                },
              },
            }}
          >
            {({ data: keyLinks }) =>
              keyLinks?.map((keyLink) => (
                <AttributeKey
                  key={keyLink.id}
                  language={language}
                  isServer={isServer}
                  variant="find"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "id",
                            method: "eq",
                            value: keyLink.attributeKeyId,
                          },
                          { column: "type", method: "eq", value: "price" },
                        ],
                      },
                    },
                  }}
                >
                  {({ data: keys }) =>
                    keys?.map((key) => (
                      <div
                        key={key.id}
                        data-module="ecommerce"
                        data-model="attribute-key"
                        data-id={key.id}
                        data-variant={variant}
                        className="contents"
                      >
                        <div
                          data-module="ecommerce"
                          data-relation="attribute-keys-to-attributes"
                          data-id={keyLink.id}
                          data-variant={variant}
                          className="contents"
                        >
                          <Attribute
                            language={language}
                            isServer={isServer}
                            variant="default"
                            dataSource="props"
                            data={attribute}
                            className="w-fit flex gap-2"
                            field={key.field}
                          />
                        </div>
                      </div>
                    ))
                  }
                </AttributeKey>
              ))
            }
          </AttributeKeysToAttributes>
        ))
      }
    </AttributesToBillingModuleCurrencies>
  );
}
