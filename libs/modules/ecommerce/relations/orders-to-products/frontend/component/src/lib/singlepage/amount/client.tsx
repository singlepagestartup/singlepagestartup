"use client";

import "client-only";

import { useEffect } from "react";
import type { IComponentProps } from "./interface";
import { api as ordersToProductsApi } from "@sps/ecommerce/relations/orders-to-products/sdk/client";
import { api as attributeKeyApi } from "@sps/ecommerce/models/attribute-key/sdk/client";
import { api as productApi } from "@sps/ecommerce/models/product/sdk/client";
import { api as attributeApi } from "@sps/ecommerce/models/attribute/sdk/client";
import { api as productsToAttributesApi } from "@sps/ecommerce/relations/products-to-attributes/sdk/client";
import { api as attributeKeysToAttributesApi } from "@sps/ecommerce/relations/attribute-keys-to-attributes/sdk/client";

export default function Client(props: IComponentProps) {
  const { set, children } = props;
  const { data: line } = ordersToProductsApi.findById({
    id: props.data.id,
    ...props.apiProps,
  });
  const priceKeys = attributeKeyApi.find({
    params: {
      filters: { and: [{ column: "type", method: "eq", value: "price" }] },
    },
    reactQueryOptions: { enabled: Boolean(line?.productId) },
  });
  const priceKeyId = priceKeys.data?.[0]?.id;
  const product = productApi.findById({
    id: line?.productId ?? "",
    reactQueryOptions: { enabled: Boolean(priceKeyId) },
  });
  const productId = product.data?.id;
  const productAttributes = productsToAttributesApi.find({
    params: {
      filters: {
        and: [{ column: "productId", method: "eq", value: productId }],
      },
    },
    reactQueryOptions: { enabled: Boolean(productId && priceKeyId) },
  });
  const attributeIds = productAttributes.data?.map((link) => link.attributeId);
  const priceLinks = attributeKeysToAttributesApi.find({
    params: {
      filters: {
        and: [
          { column: "attributeKeyId", method: "eq", value: priceKeyId },
          { column: "attributeId", method: "inArray", value: attributeIds },
        ],
      },
    },
    reactQueryOptions: { enabled: Boolean(priceKeyId && attributeIds?.length) },
  });
  const priceIds = priceLinks.data?.map((link) => link.attributeId);
  const prices = attributeApi.find({
    params: {
      filters: { and: [{ column: "id", method: "inArray", value: priceIds }] },
    },
    reactQueryOptions: { enabled: Boolean(priceIds?.length) },
  });

  const amount =
    line && priceIds?.length
      ? prices.data
          ?.reduce(
            (sum, price) => sum + Number(price.number) * line.quantity,
            0,
          )
          .toString()
      : undefined;

  useEffect(() => {
    set?.(amount);
  }, [set, amount]);

  return amount !== undefined && children ? children({ data: amount }) : null;
}
