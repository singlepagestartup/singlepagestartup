import {
  insertSchema as storeInsertSchema,
  type IModel as IStore,
} from "@sps/ecommerce/models/store/sdk/model";
import {
  insertSchema as productInsertSchema,
  type IModel as IProduct,
} from "@sps/ecommerce/models/product/sdk/model";
import {
  insertSchema as attributeInsertSchema,
  type IModel as IAttribute,
} from "@sps/ecommerce/models/attribute/sdk/model";
import {
  insertSchema as offerInsertSchema,
  type IModel as IOffer,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import {
  insertSchema as offerLinkInsertSchema,
  type IModel as IOfferLink,
} from "@sps/ecommerce/relations/stores-to-products-to-stores-to-products/sdk/model";
import {
  insertSchema as storeAttributeInsertSchema,
  type IModel as IStoreAttribute,
} from "@sps/ecommerce/relations/stores-to-attributes/sdk/model";
import {
  insertSchema as productAttributeInsertSchema,
  type IModel as IProductAttribute,
} from "@sps/ecommerce/relations/products-to-attributes/sdk/model";
import {
  insertSchema as offerAttributeInsertSchema,
  type IModel as IOfferAttribute,
} from "@sps/ecommerce/relations/stores-to-products-to-attributes/sdk/model";
import {
  insertSchema as attributeKeyAttributeInsertSchema,
  type IModel as IAttributeKeyLink,
} from "@sps/ecommerce/relations/attribute-keys-to-attributes/sdk/model";
import {
  insertSchema as attributeCurrencyInsertSchema,
  type IModel as IAttributeCurrency,
} from "@sps/ecommerce/relations/attributes-to-billing-module-currencies/sdk/model";
import { offerSettingsInputSchema } from "@sps/ecommerce/relations/stores-to-products/sdk/model/src/lib/settings";
import { z } from "zod";
import type { IModel as ICurrency } from "@sps/billing/models/currency/sdk/model";
import {
  storeProductLocaleSchema,
  storeProductRelationSchema,
  type IStoreProductRelations,
  type IStoreProductFunnel,
} from "./store-product-relations";

export interface ICatalogAttributeValue {
  id: string;
  relationId: string;
  owner: { type: "store" | "product" | "offer"; id: string };
  key: string;
  type: string;
  field: string;
  number: string | null;
  text: string;
  formula: string | null;
  currencyId?: string;
  currencyIds?: readonly string[];
}

export interface ICatalogContext {
  stores: IStore[];
  products: IProduct[];
  currencies: ICurrency[];
  offers: IOffer[];
  links: (IOfferLink & { sourceProductId?: string })[];
  attributes: ICatalogAttributeValue[];
  ownedProductIds: string[];
  storeIdByProductId: Record<string, string>;
}

const money = z
  .string()
  .max(100)
  .regex(/^(0|[1-9]\d*)(\.\d{1,8})?$/);
const priceCurrencyId = z.uuid().transform((id) => id.toLowerCase());
const newPriceSchema = z
  .object({ currencyId: priceCurrencyId, amount: money })
  .strict();
const localized = z.record(z.string(), z.string().max(100000));
const pricingFormula = z.string().trim().min(1).max(1024);

export function storeProductOfferVariants(canReadCosts: boolean) {
  return canReadCosts
    ? ["default", "hidden", "provider"]
    : ["default", "hidden"];
}

export const storeProductListSchema = z.object({
  offset: z.coerce.number().int().nonnegative().default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(180).optional(),
});

export type IStoreCurrency = Pick<ICurrency, "id" | "title">;
export const storeProductScopeSchema = z
  .object({
    storeId: z.uuid().toLowerCase(),
    productId: z.uuid().toLowerCase(),
  })
  .strict();
export const storeScopeSchema = storeProductScopeSchema.pick({ storeId: true });
export const storeDirectoryRecordSchema = z.object({
  recordId: z.uuid().toLowerCase(),
});
export const storeProductImageSchema = z.tuple([z.file()]);

export const storeProductDetailSchema = z.object({
  ordersOffset: z.coerce.number().int().min(0).max(100000).optional(),
});

const storePriceUpdateSchema = z
  .object({
    attributeId: z.uuid(),
    currencyId: priceCurrencyId,
    expectedAmount: money,
    amount: money,
  })
  .strict();
const storePriceRemovalSchema = storePriceUpdateSchema.omit({ amount: true });
const priceUpdates = z
  .array(storePriceUpdateSchema)
  .max(20)
  .refine(
    (prices) =>
      new Set(prices.map(({ currencyId }) => currencyId)).size ===
      prices.length,
  )
  .default([]);

const removedPrices = z
  .array(storePriceRemovalSchema)
  .max(20)
  .refine(
    (prices) =>
      new Set(prices.map(({ currencyId }) => currencyId)).size ===
      prices.length,
  )
  .default([]);

const newPrices = z
  .array(newPriceSchema)
  .max(20)
  .refine(
    (prices) =>
      new Set(prices.map(({ currencyId }) => currencyId)).size ===
      prices.length,
  )
  .default([]);

const translationFields = z
  .object({
    title: z.string().trim().max(180).optional(),
    shortDescription: z.string().trim().max(500).optional(),
    description: z.string().trim().max(100000).optional(),
  })
  .strict()
  .refine((entry) => Object.keys(entry).length > 0);

const translationsSchema = z
  .object({
    expectedUpdatedAt: z.iso.datetime(),
    entries: z
      .record(storeProductLocaleSchema, translationFields)
      .refine(
        (entries) =>
          Object.keys(entries).length > 0 && Object.keys(entries).length <= 30,
      ),
  })
  .strict();

export const storeProductUpdateSchema = z
  .object({
    workflow: z
      .object({ funnelId: z.uuid(), expectedFunnelId: z.uuid().nullable() })
      .strict()
      .optional(),
    language: storeProductLocaleSchema.optional(),
    product: z
      .object({
        expectedUpdatedAt: z.iso.datetime(),
        language: storeProductLocaleSchema,
        title: z.string().trim().min(1).max(180),
        shortDescription: z.string().trim().max(500),
        description: z.string().trim().max(100000),
      })
      .strict()
      .optional(),
    translations: translationsSchema.optional(),
    priceFormula: z
      .object({
        offerId: z.uuid().optional(),
        expected: z.string().nullable(),
        expression: pricingFormula,
      })
      .strict()
      .optional(),
    productPrices: priceUpdates,
    productNewPrices: newPrices,
    relation: storeProductRelationSchema.optional(),
    offer: z
      .object({
        id: z.uuid(),
        sku: z
          .object({
            expected: z.string(),
            value: z.string().trim().min(1).max(200),
          })
          .strict()
          .optional(),
        workPayment: z
          .object({
            mode: z.enum(["checkout", "metered", "fixed-result"]),
            expectedMode: z.enum(["metered", "fixed-result"]).nullable(),
            reserveUsd: money.optional(),
            markupPercent: money.optional(),
          })
          .strict()
          .optional(),
        prices: priceUpdates,
        newPrices,
        removedPrices,
      })
      .strict()
      .refine(
        ({ sku, workPayment, prices, newPrices, removedPrices }) =>
          Boolean(sku) ||
          Boolean(workPayment) ||
          prices.length > 0 ||
          newPrices.length > 0 ||
          removedPrices.length > 0,
      )
      .optional(),
  })
  .strict()
  .refine(({ product, translations }) => !(product && translations))
  .refine(
    ({
      product,
      translations,
      workflow,
      offer,
      priceFormula,
      productPrices,
      productNewPrices,
      relation,
    }) =>
      Boolean(
        product ||
        translations ||
        workflow ||
        offer ||
        priceFormula ||
        productPrices.length ||
        productNewPrices.length ||
        relation,
      ),
  );

export type IStoreProductUpdate = z.input<typeof storeProductUpdateSchema>;

export interface IStoreProductPrice {
  attributeId: string;
  currencyId: string;
  currencyTitle: string;
  currencySymbol: string;
  amount: string;
  editable: boolean;
}

export interface IStoreProductOffer {
  id: string;
  sku: string;
  variant: IOffer["variant"];
  configurationKey: string;
  closedForNewOrders?: boolean;
  billingMode?: "fixed" | "formula";
  priceFormula?: { expression: string | null; editable: boolean };
  workCurrencyId?: string;
  settings?: IOffer["settings"];
  editable: boolean;
  prices: IStoreProductPrice[];
}

export interface IStoreProduct {
  product: Pick<
    IProduct,
    | "id"
    | "slug"
    | "title"
    | "adminTitle"
    | "shortDescription"
    | "description"
    | "kind"
    | "type"
  > & { updatedAt: string };
  offers: IStoreProductOffer[];
  productPrices: IStoreProductPrice[];
}

export interface IStoreProductList {
  items: IStoreProduct[];
  total: number;
  nextOffset?: number;
}

export interface IStoreProductOrder {
  id: string;
  type: string;
  status: string;
  createdAt: string;
  quantity: number;
}

export interface IStoreProductDetail extends IStoreProduct {
  canEditProduct: boolean;
  priceFormula?: { expression: string | null; editable: boolean };
  orders?: { items: IStoreProductOrder[]; nextOffset?: number };
  funnels?: IStoreProductFunnel[];
  workflow?: { funnelId: string | null; options: IStoreProductFunnel[] };
  relations?: IStoreProductRelations;
}

export const catalogCreateOfferSchema = z
  .object({
    storeId: z.uuid().optional(),
    productId: z.uuid().optional(),
    language: storeProductLocaleSchema.optional(),
    product: z
      .object({
        title: localized.refine((value) =>
          Object.values(value).some((text) => text.trim().length > 0),
        ),
        slug: z
          .string()
          .regex(/^[a-z0-9-]+$/)
          .max(200)
          .optional(),
        adminTitle: z.string().max(200).optional(),
        shortDescription: localized.optional(),
        description: localized.optional(),
        kind: productInsertSchema.shape.kind.unwrap(),
        type: z.enum(["one_off", "subscription"]).default("one_off"),
        singleUnitPerOrder: productInsertSchema.shape.singleUnitPerOrder,
        formula: pricingFormula.optional(),
        formulaVersion: z.string().min(1).max(100).optional(),
      })
      .strict()
      .refine(({ formula, formulaVersion }) => !formulaVersion || formula, {
        message: "A formula version requires a price formula",
        path: ["formulaVersion"],
      })
      .optional(),
    formula: pricingFormula.optional(),
    prices: z.array(newPriceSchema).min(1).max(20),
    stockQuantity: z
      .union([
        z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
        z
          .string()
          .regex(/^(0|[1-9]\d*)$/)
          .refine((value) => Number.isSafeInteger(Number(value))),
        z.null(),
      ])
      .optional(),
    variant: z.enum(["default", "provider"]).default("default"),
    configurationKey: z.string().max(200).default(""),
    settings: offerSettingsInputSchema.default({}),
  })
  .strict()
  .refine((input) => Boolean(input.productId) !== Boolean(input.product), {
    message: "Choose an existing product or supply a new product",
  })
  .refine((input) => !(input.formula && input.product?.formula), {
    message: "Supply one offer price formula",
  })
  .refine(
    (input) =>
      new Set(input.prices.map((price) => price.currencyId)).size ===
      input.prices.length,
    { message: "Each offer currency must be unique" },
  );

export type ICatalogCreateOfferInput = z.input<typeof catalogCreateOfferSchema>;

const selectedCatalogIds = z
  .array(z.uuid())
  .max(100)
  .refine((ids) => new Set(ids).size === ids.length);

export const storeProductCreateOfferSchema = catalogCreateOfferSchema
  .safeExtend({
    categoryIds: selectedCatalogIds.optional(),
    attributeIds: selectedCatalogIds.optional(),
  })
  .refine(
    ({ product, categoryIds }) => Boolean(product) || !categoryIds?.length,
    { message: "Select categories when creating a new product" },
  );

export const storeProductCreateSchema =
  storeProductCreateOfferSchema.safeExtend({
    storeId: z.uuid(),
    product: catalogCreateOfferSchema.shape.product.unwrap(),
    productId: z.never().optional(),
  });

export const storeExistingProductOfferCreateSchema =
  storeProductCreateOfferSchema.safeExtend({
    storeId: z.uuid(),
    productId: z.uuid(),
    product: z.never().optional(),
    categoryIds: z.never().optional(),
  });

export type IStoreProductCreate = Omit<
  z.input<typeof storeProductCreateSchema>,
  "storeId" | "productId"
>;
export type IStoreExistingProductOfferCreate = Omit<
  z.input<typeof storeExistingProductOfferCreateSchema>,
  "storeId" | "productId" | "product" | "categoryIds"
>;

export type IStoreProductCreateOfferInput = z.input<
  typeof storeProductCreateOfferSchema
>;
export interface ICatalogCreateOfferResult {
  product: IProduct;
  offer: IOffer;
}

export const catalogAttributeValueSchema = z
  .object({
    key: z.string().regex(/^[a-z][a-z0-9_-]{0,99}$/),
    field: z.enum(["number", "string", "formula"]),
    type: z.string().max(100).default("feature"),
    number: z.union([money, z.number().finite().min(0)]).optional(),
    string: z.string().max(2000).optional(),
    formula: pricingFormula.optional(),
    currencyId: z.uuid().optional(),
  })
  .strict();

export const catalogSetAttributeSchema = catalogAttributeValueSchema
  .extend({
    owner: z
      .object({ type: z.enum(["store", "product", "offer"]), id: z.uuid() })
      .strict(),
  })
  .refine(
    (input) =>
      input[input.field] !== undefined &&
      [input.number, input.string, input.formula].filter(
        (value) => value !== undefined,
      ).length === 1,
    { message: "Supply exactly one value matching the field" },
  )
  .superRefine((input, context) => {
    if (
      input.key === "stock_quantity" &&
      (input.owner.type !== "offer" ||
        input.field !== "number" ||
        input.currencyId ||
        !/^(0|[1-9]\d*)$/.test(String(input.number)) ||
        !Number.isSafeInteger(Number(input.number)))
    ) {
      context.addIssue({
        code: "custom",
        message:
          "Stock requires an exact integer on one offer without a currency",
      });
    }
    if (input.key === "price_formula") {
      if (
        input.owner.type === "store" ||
        input.currencyId ||
        (input.field !== "formula" &&
          (input.field !== "string" ||
            !pricingFormula.safeParse(input.string).success))
      ) {
        context.addIssue({
          code: "custom",
          message:
            "A price formula belongs to a product or offer and has no currency",
        });
      }
    }
  })
  .transform((input) => {
    if (input.key === "price_formula" && input.field === "string") {
      const { string, ...rest } = input;
      return { ...rest, field: "formula" as const, formula: string!.trim() };
    }
    return input;
  });
export type ICatalogSetAttributeInput = z.input<
  typeof catalogSetAttributeSchema
>;

const recordSchemas = {
  stores: storeInsertSchema.omit({
    id: true,
    createdAt: true,
    updatedAt: true,
  }),
  products: productInsertSchema.omit({
    id: true,
    createdAt: true,
    updatedAt: true,
  }),
  attributes: attributeInsertSchema.omit({
    id: true,
    createdAt: true,
    updatedAt: true,
  }),
  "stores-to-products": offerInsertSchema.omit({
    id: true,
    createdAt: true,
    updatedAt: true,
  }),
  "stores-to-products-to-stores-to-products": offerLinkInsertSchema.omit({
    id: true,
    createdAt: true,
    updatedAt: true,
  }),
  "stores-to-attributes": storeAttributeInsertSchema.omit({
    id: true,
    createdAt: true,
    updatedAt: true,
  }),
  "products-to-attributes": productAttributeInsertSchema.omit({
    id: true,
    createdAt: true,
    updatedAt: true,
  }),
  "stores-to-products-to-attributes": offerAttributeInsertSchema.omit({
    id: true,
    createdAt: true,
    updatedAt: true,
  }),
  "attribute-keys-to-attributes": attributeKeyAttributeInsertSchema.omit({
    id: true,
    createdAt: true,
    updatedAt: true,
  }),
  "attributes-to-billing-module-currencies": attributeCurrencyInsertSchema.omit(
    {
      id: true,
      createdAt: true,
      updatedAt: true,
    },
  ),
} as const;

export const catalogStoreCreate = recordSchemas.stores.strict();
export const catalogStoreUpdate = recordSchemas.stores.partial().strict();
export const catalogProductUpdate = recordSchemas.products
  .partial()
  .extend({
    _expectedMetadata: recordSchemas.products.shape.metadata.optional(),
  })
  .strict()
  .refine(
    (value) =>
      !Object.hasOwn(value, "_expectedMetadata") ||
      Object.hasOwn(value, "metadata"),
    { message: "A product metadata version requires metadata values" },
  );
export const catalogOfferCreate = recordSchemas["stores-to-products"]
  .omit({ storeId: true })
  .strict();
export const catalogOfferUpdate = catalogOfferCreate
  .omit({ productId: true })
  .partial()
  .strict();
export const catalogOfferLinkCreate = recordSchemas[
  "stores-to-products-to-stores-to-products"
]
  .omit({ sourceStoresToProductsId: true })
  .strict();
export const catalogOfferLinkUpdate = catalogOfferLinkCreate
  .omit({ targetStoresToProductsId: true })
  .partial()
  .strict();
const attributeDate = z
  .union([
    z.date(),
    z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
    z.iso.date().transform((value) => new Date(value)),
  ])
  .nullable();

export const catalogAttributeUpdate = recordSchemas.attributes
  .extend({ date: attributeDate, datetime: attributeDate })
  .partial()
  .strict();
export const catalogStoreAttributeCreate = recordSchemas["stores-to-attributes"]
  .omit({ storeId: true })
  .strict();
export const catalogProductAttributeCreate = recordSchemas[
  "products-to-attributes"
]
  .omit({ productId: true })
  .strict();
export const catalogOfferAttributeCreate = recordSchemas[
  "stores-to-products-to-attributes"
]
  .omit({ storesToProductsId: true })
  .strict();
export const catalogAttributeKeyLinkCreate = recordSchemas[
  "attribute-keys-to-attributes"
]
  .omit({ attributeId: true })
  .strict();
export const catalogAttributeCurrencyCreate = recordSchemas[
  "attributes-to-billing-module-currencies"
]
  .omit({ attributeId: true })
  .strict();

export const catalogStoreAttributeUpdate = catalogStoreAttributeCreate
  .omit({ attributeId: true })
  .partial()
  .strict();
export const catalogProductAttributeUpdate = catalogProductAttributeCreate
  .omit({ attributeId: true })
  .partial()
  .strict();
export const catalogOfferAttributeUpdate = catalogOfferAttributeCreate
  .omit({ attributeId: true })
  .partial()
  .strict();
export const catalogAttributeKeyLinkUpdate = catalogAttributeKeyLinkCreate
  .omit({ attributeKeyId: true })
  .partial()
  .strict();
export const catalogAttributeCurrencyUpdate = catalogAttributeCurrencyCreate
  .omit({ billingModuleCurrencyId: true })
  .partial()
  .strict();

// HTTP responses preserve the effective model fields and serialize dates as ISO strings.
type TJsonField<T> = T extends Date ? string : T;
type TCatalogResponse<T> = { [K in keyof T]: TJsonField<T[K]> };

export type ICatalogAttributeResult = TCatalogResponse<IAttribute>;
export type ICatalogStoreResult = TCatalogResponse<IStore>;
export type ICatalogProductResult = TCatalogResponse<IProduct>;
export type ICatalogOfferResult = TCatalogResponse<IOffer>;
export type ICatalogOfferLinkResult = TCatalogResponse<IOfferLink>;
export type ICatalogStoreAttributeResult = TCatalogResponse<IStoreAttribute>;
export type ICatalogProductAttributeResult =
  TCatalogResponse<IProductAttribute>;
export type ICatalogOfferAttributeResult = TCatalogResponse<IOfferAttribute>;
export type ICatalogAttributeKeyLinkResult =
  TCatalogResponse<IAttributeKeyLink>;
export type ICatalogAttributeCurrencyResult =
  TCatalogResponse<IAttributeCurrency>;

export type ICatalogAttributeValueInput = z.input<
  typeof catalogAttributeValueSchema
>;
export type ICatalogStoreCreateInput = z.input<typeof catalogStoreCreate>;
export type ICatalogStoreUpdateInput = z.input<typeof catalogStoreUpdate>;
export type ICatalogProductUpdateInput = z.input<typeof catalogProductUpdate>;
export type ICatalogOfferCreateInput = z.input<typeof catalogOfferCreate>;
export type ICatalogOfferUpdateInput = z.input<typeof catalogOfferUpdate>;
export type ICatalogOfferLinkCreateInput = z.input<
  typeof catalogOfferLinkCreate
>;
export type ICatalogOfferLinkUpdateInput = z.input<
  typeof catalogOfferLinkUpdate
>;
export type ICatalogAttributeUpdateInput = z.input<
  typeof catalogAttributeUpdate
>;
export type ICatalogStoreAttributeCreateInput = z.input<
  typeof catalogStoreAttributeCreate
>;
export type ICatalogStoreAttributeUpdateInput = z.input<
  typeof catalogStoreAttributeUpdate
>;
export type ICatalogProductAttributeCreateInput = z.input<
  typeof catalogProductAttributeCreate
>;
export type ICatalogProductAttributeUpdateInput = z.input<
  typeof catalogProductAttributeUpdate
>;
export type ICatalogOfferAttributeCreateInput = z.input<
  typeof catalogOfferAttributeCreate
>;
export type ICatalogOfferAttributeUpdateInput = z.input<
  typeof catalogOfferAttributeUpdate
>;
export type ICatalogAttributeKeyLinkCreateInput = z.input<
  typeof catalogAttributeKeyLinkCreate
>;
export type ICatalogAttributeKeyLinkUpdateInput = z.input<
  typeof catalogAttributeKeyLinkUpdate
>;
export type ICatalogAttributeCurrencyCreateInput = z.input<
  typeof catalogAttributeCurrencyCreate
>;
export type ICatalogAttributeCurrencyUpdateInput = z.input<
  typeof catalogAttributeCurrencyUpdate
>;
