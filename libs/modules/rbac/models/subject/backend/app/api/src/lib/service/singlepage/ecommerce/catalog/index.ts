import { route as storesRoute } from "@sps/ecommerce/models/store/sdk/model";
import { route as productsRoute } from "@sps/ecommerce/models/product/sdk/model";
import { route as attributesRoute } from "@sps/ecommerce/models/attribute/sdk/model";
import { route as attributeKeysRoute } from "@sps/ecommerce/models/attribute-key/sdk/model";
import { route as storesToProductsRoute } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { route as storesToProductsToStoresToProductsRoute } from "@sps/ecommerce/relations/stores-to-products-to-stores-to-products/sdk/model";
import { route as storesToAttributesRoute } from "@sps/ecommerce/relations/stores-to-attributes/sdk/model";
import { route as productsToAttributesRoute } from "@sps/ecommerce/relations/products-to-attributes/sdk/model";
import { route as storesToProductsToAttributesRoute } from "@sps/ecommerce/relations/stores-to-products-to-attributes/sdk/model";
import { route as attributeKeysToAttributesRoute } from "@sps/ecommerce/relations/attribute-keys-to-attributes/sdk/model";
import { route as attributesToBillingModuleCurrenciesRoute } from "@sps/ecommerce/relations/attributes-to-billing-module-currencies/sdk/model";
import type { IModel as IOffer } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { randomUUID } from "node:crypto";
import { compileTariffFormula } from "@sps/backend-utils";
import type { FindServiceProps } from "@sps/shared-backend-api";
import { internationalization } from "@sps/shared-configuration";
import { getLocalizedText } from "@sps/shared-utils/localized-text";

import type { IPublicationProductInterval } from "@sps/rbac/models/subject/sdk/model/src/lib/blog-publication-products";
import {
  catalogCreateOfferSchema,
  catalogSetAttributeSchema,
  type ICatalogCreateOfferInput,
  type ICatalogCreateOfferResult,
  type ICatalogSetAttributeInput,
} from "@sps/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog";

export interface IRecord {
  id: string;
  [key: string]: unknown;
}
export interface IEntityService {
  find(props?: FindServiceProps): Promise<IRecord[]>;
  findById(props: { id: string }): Promise<IRecord | null | undefined>;
  create(props: { data: Record<string, unknown> }): Promise<IRecord>;
  delete?(props: { id: string }): Promise<IRecord>;
  update(props: {
    id: string;
    data: Record<string, unknown>;
  }): Promise<IRecord>;
}
export interface IConstructorProps {
  issueRecordPermissions(paths: readonly string[]): Promise<void>;
  repository: {
    withCatalogLock<T>(keys: string[], operation: () => Promise<T>): Promise<T>;
  };
  entities: Record<string, IEntityService>;
  validateWorkTariff(offerId: string, expression?: string): Promise<unknown>;
  stock: {
    withOfferLocks<T>(
      props: { offerIds: string[] },
      operation: () => Promise<T>,
    ): Promise<T>;
    reservedQuantities(props: {
      offerIds: string[];
    }): Promise<Record<string, number>>;
  };
}
export interface IMutation {
  subjectId?: string;
  expectedUpdatedAt?: string;
  operator?: boolean;
  scope?: {
    storeId: string;
    offerId?: string;
    productId?: string;
    attributeId?: string;
    parentColumn?: string;
  };
  entity: string;
  id?: string;
  method: string;
  data: Record<string, unknown>;
}

interface IPriceInput {
  currencyId: string;
  amount: string;
}

interface IOfferPriceScope {
  storeId: string;
  productId: string;
  language?: string;
}

const catalogReadRoutes = {
  stores: storesRoute,
  products: productsRoute,
  attributes: attributesRoute,
  "attribute-keys": attributeKeysRoute,
  "stores-to-products": storesToProductsRoute,
  "stores-to-products-to-stores-to-products":
    storesToProductsToStoresToProductsRoute,
  "stores-to-attributes": storesToAttributesRoute,
  "products-to-attributes": productsToAttributesRoute,
  "stores-to-products-to-attributes": storesToProductsToAttributesRoute,
  "attribute-keys-to-attributes": attributeKeysToAttributesRoute,
  "attributes-to-billing-module-currencies":
    attributesToBillingModuleCurrenciesRoute,
} as const;

export class Service {
  constructor(readonly dependencies: IConstructorProps) {}

  private async createPublic(
    entity: keyof typeof catalogReadRoutes,
    input: { data: Record<string, unknown> },
  ) {
    const row = await this.entity(entity).create(input);
    await this.dependencies.issueRecordPermissions([
      catalogReadRoutes[entity] + "/" + row.id,
    ]);
    return row;
  }

  async storeScope(subjectId: string) {
    const grants = await this.find("subjects-to-ecommerce-module-stores", {
      subjectId,
      variant: "owner",
    });
    const ids = new Set(
      grants.map((grant) => String(grant.ecommerceModuleStoreId)),
    );
    return { ids };
  }

  async context(subjectId: string) {
    const { ids } = await this.storeScope(subjectId);
    const ownedStores = ids.size
      ? (
          await this.entity("stores").find({
            params: {
              filters: {
                and: [{ column: "id", method: "inArray", value: [...ids] }],
              },
            },
          })
        ).filter((store) => ids.has(store.id))
      : [];
    const [products, currencies] = await Promise.all([
      this.entity("products").find({
        params: {
          filters: {
            and: [{ column: "variant", method: "eq", value: "default" }],
          },
          limit: 200,
        },
      }),
      this.entity("currencies").find(),
    ]);
    const [grants, { offers, archived }] = await Promise.all([
      this.find("subjects-to-ecommerce-module-products", {
        subjectId,
        variant: "owner",
      }),
      this.productOffers(),
    ]);
    const activeStoreIds = new Set(ownedStores.map((store) => store.id));
    const writable = (offer: IRecord) =>
      activeStoreIds.has(String(offer.storeId)) &&
      !(offer.settings as IOffer["settings"] | undefined)?.walletDeposit;
    const writableOffers = offers.filter(writable);
    const writableOfferIds = new Set(writableOffers.map((offer) => offer.id));
    const editableProducts = new Set(
      grants.map((grant) => String(grant.ecommerceModuleProductId)),
    );
    // An archived SKU retains the product's store without making the SKU visible.
    const unavailableProducts = new Set<string>();
    const storeIdByProductId: Record<string, string> = {};
    for (const offer of [...offers, ...archived]) {
      const productId = String(offer.productId);
      if (!writable(offer)) {
        unavailableProducts.add(productId);
      } else if (
        storeIdByProductId[productId] &&
        storeIdByProductId[productId] !== offer.storeId
      ) {
        unavailableProducts.add(productId);
      } else {
        editableProducts.add(productId);
        storeIdByProductId[productId] = String(offer.storeId);
      }
    }
    for (const id of unavailableProducts) {
      editableProducts.delete(id);
      delete storeIdByProductId[id];
    }
    const ownedProductIds = [...editableProducts];
    const references: {
      relationId: string;
      attributeId: string;
      owner: { type: "store" | "product" | "offer"; id: string };
    }[] = [];
    for (const [relation, column, type, ownerIds] of [
      [
        "stores-to-attributes",
        "storeId",
        "store",
        ownedStores.map((store) => store.id),
      ],
      ["products-to-attributes", "productId", "product", ownedProductIds],
      [
        "stores-to-products-to-attributes",
        "storesToProductsId",
        "offer",
        writableOffers.map((offer) => offer.id),
      ],
    ] as const) {
      if (!ownerIds.length) {
        continue;
      }
      const rows = await this.entity(relation).find({
        params: {
          filters: {
            and: [{ column, method: "inArray", value: [...ownerIds] }],
          },
        },
      });
      for (const row of rows) {
        references.push({
          relationId: row.id,
          attributeId: String(row.attributeId),
          owner: { type, id: String(row[column]) },
        });
      }
    }
    const attributeIds = [
      ...new Set(references.map((reference) => reference.attributeId)),
    ];
    const [attributeRows, keyLinks, currencyLinks, keys, allLinks] =
      await Promise.all([
        attributeIds.length
          ? this.entity("attributes").find({
              params: {
                filters: {
                  and: [
                    { column: "id", method: "inArray", value: attributeIds },
                  ],
                },
              },
            })
          : [],
        attributeIds.length
          ? this.entity("attribute-keys-to-attributes").find({
              params: {
                filters: {
                  and: [
                    {
                      column: "attributeId",
                      method: "inArray",
                      value: attributeIds,
                    },
                  ],
                },
              },
            })
          : [],
        attributeIds.length
          ? this.entity("attributes-to-billing-module-currencies").find({
              params: {
                filters: {
                  and: [
                    {
                      column: "attributeId",
                      method: "inArray",
                      value: attributeIds,
                    },
                  ],
                },
              },
            })
          : [],
        this.entity("attribute-keys").find(),
        this.entity("stores-to-products-to-stores-to-products").find(),
      ]);
    const currenciesByAttribute = new Map<string, string[]>();
    for (const link of currencyLinks) {
      const attributeId = String(link.attributeId);
      const linkedCurrencies = currenciesByAttribute.get(attributeId) ?? [];
      linkedCurrencies.push(String(link.billingModuleCurrencyId));
      currenciesByAttribute.set(attributeId, linkedCurrencies);
    }
    const attributes = references.flatMap((reference) => {
      const attribute = attributeRows.find(
        (row) => row.id === reference.attributeId,
      );
      if (!attribute) {
        return [];
      }
      const storeAttribute = reference.owner.type === "store";
      const currencyIds = currenciesByAttribute.get(attribute.id) ?? [];
      const currencyId =
        storeAttribute && currencyIds.length > 1 ? undefined : currencyIds[0];
      return keyLinks
        .filter((link) => link.attributeId === attribute.id)
        .flatMap((link) => {
          const key = keys.find((key) => key.id === link.attributeKeyId);
          if (!key) {
            return [];
          }
          return [
            {
              id: attribute.id,
              relationId: reference.relationId,
              owner: reference.owner,
              key: String(key.slug),
              type: String(key.type),
              field: String(key.field),
              number:
                attribute.number == null ? null : String(attribute.number),
              text:
                key.field === "formula"
                  ? ""
                  : String(
                      (attribute.string as Record<string, unknown> | null)
                        ?.en ?? "",
                    ),
              formula:
                key.field === "formula" && typeof attribute.formula === "string"
                  ? attribute.formula
                  : null,
              currencyId,
              ...(storeAttribute && { currencyIds }),
            },
          ];
        });
    });
    const serviceProductIds = new Set(
      products
        .filter((product) => product.kind === "service")
        .map((product) => product.id),
    );
    const offersById = new Map(offers.map((offer) => [offer.id, offer]));
    return {
      stores: ownedStores,
      products,
      currencies,
      offers: offers.filter(
        (offer) =>
          offer.variant === "provider" ||
          (offer.variant === "default" &&
            serviceProductIds.has(String(offer.productId))) ||
          writableOfferIds.has(offer.id),
      ),
      links: allLinks.flatMap((link) => {
        const source = offersById.get(String(link.sourceStoresToProductsId));
        if (!source) {
          return [];
        }
        const visible =
          writableOfferIds.has(source.id) &&
          (link.variant === "fulfilled-by" ||
            editableProducts.has(String(source.productId)));
        return visible ? [{ ...link, sourceProductId: source.productId }] : [];
      }),
      attributes,
      ownedProductIds,
      storeIdByProductId,
    };
  }

  protected entity(name: string) {
    const service = this.dependencies.entities[name];
    if (!service) {
      throw new Error("Validation error. Unsupported catalogue entity");
    }
    return service;
  }

  protected async find(name: string, fields: Record<string, unknown>) {
    const result = await this.entity(name).find({
      params: {
        filters: {
          and: Object.entries(fields).map(([column, value]) => ({
            column,
            method: "eq",
            value: value as string,
          })),
        },
      },
    });
    return result.filter((row) =>
      Object.entries(fields).every(([key, value]) => row[key] === value),
    );
  }

  protected async record(name: string, id: string) {
    const record = await this.entity(name).findById({ id });
    if (!record) {
      throw new Error("Validation error. Catalogue record is unavailable");
    }
    return record;
  }

  protected denied(): never {
    throw new Error(
      "Permission error. This catalogue record belongs to another owner",
    );
  }

  async validateProductFormula(expression: string, productIds: string[]) {
    let compiled;
    try {
      compiled = compileTariffFormula(expression);
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : "Invalid price formula";
      throw new Error(`Validation error. ${reason}`);
    }
    if (
      ["usd_per_million_wallet_tokens", "topup_tokens", "topup_usd"].some(
        (variable) => compiled.variables.includes(variable),
      )
    ) {
      throw new Error(
        "Validation error. Wallet-token conversion inputs cannot price a new offer",
      );
    }
    if (
      compiled.variables.includes("provider_usd") &&
      !compiled.isLinearIn("provider_usd")
    ) {
      throw new Error(
        "Validation error. Work pricing must be proportional to provider_usd",
      );
    }
    if (productIds.length && compiled.variables.includes("provider_usd")) {
      throw new Error(
        "Validation error. Work pricing belongs to a store offer",
      );
    }
  }

  private async formulaOwners(attributeId: string) {
    const [owners, currencies] = await Promise.all([
      this.attributeOwners(attributeId),
      this.find("attributes-to-billing-module-currencies", { attributeId }),
    ]);
    if (owners.some(({ type }) => type === "store") || currencies.length) {
      throw new Error(
        "Validation error. A price formula belongs to a product or offer and has no currency",
      );
    }
    return owners;
  }

  private async validateOwnedFormula(
    expression: string,
    owner: { type: string; id: string },
  ) {
    await this.validateProductFormula(
      expression,
      owner.type === "product" ? [owner.id] : [],
    );
    if (owner.type === "offer") {
      await this.validateWorkOffer(owner.id, expression);
    }
  }

  private async attributeKeys(attributeId: string) {
    const links = await this.find("attribute-keys-to-attributes", {
      attributeId,
    });
    return Promise.all(
      links.map((link) =>
        this.record("attribute-keys", String(link.attributeKeyId)),
      ),
    );
  }

  private async assertUniqueOwnerFormula(
    owner: { type: string; id: string },
    attributeId: string,
  ) {
    const offer = owner.type === "offer";
    const [[key], productLinks] = await Promise.all([
      this.find("attribute-keys", { slug: "price_formula" }),
      this.find(
        offer ? "stores-to-products-to-attributes" : "products-to-attributes",
        offer ? { storesToProductsId: owner.id } : { productId: owner.id },
      ),
    ]);
    const otherAttributeIds = productLinks
      .map((link) => String(link.attributeId))
      .filter((id) => id !== attributeId);
    if (!key || !otherAttributeIds.length) {
      return;
    }
    const existing = await this.entity("attribute-keys-to-attributes").find({
      params: {
        filters: {
          and: [
            { column: "attributeKeyId", method: "eq", value: key.id },
            {
              column: "attributeId",
              method: "inArray",
              value: otherAttributeIds,
            },
          ],
        },
        limit: 1,
      },
    });
    if (existing.length) {
      throw new Error(
        "Validation error. Each product or offer can have only one price formula",
      );
    }
  }

  async validateWorkOffer(offerId: string, expression?: string) {
    try {
      await this.dependencies.validateWorkTariff(offerId, expression);
    } catch (error) {
      if (
        !(error instanceof Error) ||
        !error.message.startsWith("Configuration error. ")
      ) {
        throw error;
      }
      throw new Error(
        error.message.replace("Configuration error. ", "Validation error. "),
      );
    }
  }

  private async productOffers(productId?: string) {
    const service = this.entity("stores-to-products");
    const filters = productId
      ? {
          and: [
            { column: "productId", method: "eq" as const, value: productId },
          ],
        }
      : undefined;
    const [offers, archived] = await Promise.all([
      service.find({ params: { filters } }),
      service.find({ params: { filters, deleted: "only" } }),
    ]);
    return { offers, archived };
  }

  private assertSellerOffers(offers: IRecord[]) {
    if (
      offers.some(
        (offer) =>
          (offer.settings as IOffer["settings"] | undefined)?.walletDeposit,
      )
    ) {
      throw new Error(
        "Permission error. Wallet deposits require an administrator",
      );
    }
  }

  async assertOwner(
    subjectId: string,
    type: "store" | "product" | "offer",
    id: string,
    admin = false,
    storeId?: string,
  ) {
    if (admin) {
      return;
    }
    if (type === "store") {
      const grants = await this.find("subjects-to-ecommerce-module-stores", {
        subjectId,
        ecommerceModuleStoreId: id,
        variant: "owner",
      });
      if (!grants.length || !(await this.entity("stores").findById({ id }))) {
        this.denied();
      }
      return;
    }
    if (type === "offer") {
      const offer = await this.record("stores-to-products", id);
      this.assertSellerOffers([offer]);
      if (storeId && offer.storeId !== storeId) this.denied();
      await this.assertOwner(subjectId, "store", String(offer.storeId), false);
      return;
    }
    await this.record("products", id);
    const { offers, archived } = await this.productOffers(id);
    const links = [...offers, ...archived];
    this.assertSellerOffers(links);
    if (links.length) {
      const parent = String(links[0].storeId);
      if (
        (storeId && storeId !== parent) ||
        links.some((offer) => offer.storeId !== parent)
      ) {
        this.denied();
      }
      await this.assertOwner(subjectId, "store", parent, false);
      return;
    }
    if (storeId) {
      this.denied();
    }
    await this.assertStandaloneProductOwner(subjectId, id);
  }

  async assertLink(
    entity: keyof typeof catalogReadRoutes,
    column: string,
    parentId: string,
    linkId: string,
  ) {
    const link = await this.record(entity, linkId);
    if (link[column] !== parentId) this.denied();
  }

  async assertStoreOffer(subjectId: string, storeId: string, offerId: string) {
    const offer = await this.record("stores-to-products", offerId);
    if (offer.storeId !== storeId) this.denied();
    await this.assertOwner(subjectId, "offer", offerId);
  }

  async assertStoreAttribute(
    subjectId: string,
    storeId: string,
    attributeId: string,
  ) {
    const owners = await this.attributeOwners(attributeId);
    if (!owners.length) this.denied();
    for (const owner of owners) {
      if (owner.type === "offer") {
        await this.assertStoreOffer(subjectId, storeId, owner.id);
      } else if (owner.type === "product") {
        await this.assertOwner(subjectId, "product", owner.id, false, storeId);
      } else if (owner.id !== storeId) {
        this.denied();
      } else {
        await this.assertOwner(subjectId, "store", storeId);
      }
    }
  }

  private async assertStandaloneProductOwner(subjectId: string, id: string) {
    const owners = await this.find("subjects-to-ecommerce-module-products", {
      subjectId,
      ecommerceModuleProductId: id,
      variant: "owner",
    });
    if (!owners.length) {
      this.denied();
    }
  }

  private async isPublicationProduct(productId: string) {
    const links = await this.find("profiles-to-ecommerce-module-products", {
      ecommerceModuleProductId: productId,
      variant: "publication",
    });
    return links.length > 0;
  }

  private async assertProductSupportsNewOffer(
    subjectId: string,
    storeId: string,
    productId: string,
    admin = false,
  ) {
    if (await this.isPublicationProduct(productId)) {
      throw new Error(
        "Permission error. Publication products only use their original store offer",
      );
    }
    const { offers, archived } = await this.productOffers(productId);
    const links = [...offers, ...archived];
    if (links.some((offer) => offer.storeId !== storeId)) {
      throw new Error(
        "Conflict error. This product already belongs to another store",
      );
    }
    if (admin) {
      return;
    }
    this.assertSellerOffers(links);
    if (!links.length) {
      await this.assertStandaloneProductOwner(subjectId, productId);
    }
  }

  protected async attributeOwners(attributeId: string) {
    const scopes: { type: "store" | "product" | "offer"; id: string }[] = [];
    for (const [relation, column, type] of [
      ["stores-to-attributes", "storeId", "store"],
      ["products-to-attributes", "productId", "product"],
      ["stores-to-products-to-attributes", "storesToProductsId", "offer"],
    ] as const) {
      const links = await this.find(relation, { attributeId });
      for (const link of links) {
        scopes.push({ type, id: String(link[column]) });
      }
    }
    return scopes;
  }

  protected async assertAttribute(
    subjectId: string,
    id: string,
    admin: boolean,
    allowUnlinked = false,
  ) {
    const owners = await this.attributeOwners(id);
    if (!owners.length && !allowUnlinked && !admin) {
      this.denied();
    }
    for (const owner of owners) {
      await this.assertOwner(subjectId, owner.type, owner.id, admin);
    }
  }

  protected async stockOffers(attributeId: string) {
    const keys = await this.find("attribute-keys-to-attributes", {
      attributeId,
    });
    for (const link of keys) {
      const key = await this.record(
        "attribute-keys",
        String(link.attributeKeyId),
      );
      if (key.slug === "stock_quantity") {
        const links = await this.find("stores-to-products-to-attributes", {
          attributeId,
        });
        return links.map((item) => String(item.storesToProductsId));
      }
    }
    return [];
  }

  protected stockValue(value: unknown): number {
    if (
      (typeof value !== "number" && typeof value !== "string") ||
      !/^(0|[1-9]\d*)$/.test(String(value)) ||
      !Number.isSafeInteger(Number(value))
    ) {
      throw new Error(
        "Validation error. Stock must be an exact non-negative integer",
      );
    }
    return Number(value);
  }

  protected async assertStock(offerIds: string[], value: unknown) {
    const stock = this.stockValue(value);
    const reserved = await this.dependencies.stock.reservedQuantities({
      offerIds,
    });
    for (const offerId of offerIds) {
      if (stock < (reserved[offerId] ?? 0)) {
        throw new Error(
          "Validation error. Stock cannot be lower than outstanding reservations",
        );
      }
    }
  }

  protected async affectedOffers(props: IMutation, previous?: IRecord) {
    const data = { ...previous, ...props.data };
    if (props.entity === "stores-to-products") {
      return props.id ? [props.id] : [];
    }
    if (props.entity === "stores-to-products-to-attributes") {
      return [
        ...new Set(
          [previous?.storesToProductsId, data.storesToProductsId]
            .filter(Boolean)
            .map(String),
        ),
      ];
    }
    if (props.entity === "attributes" && props.id) {
      return this.stockOffers(props.id);
    }
    if (
      [
        "attribute-keys-to-attributes",
        "attributes-to-billing-module-currencies",
      ].includes(props.entity)
    ) {
      const ids = [
        ...new Set(
          [previous?.attributeId, data.attributeId].filter(Boolean).map(String),
        ),
      ];
      return (
        await Promise.all(
          ids.map(async (id) =>
            (
              await this.find("stores-to-products-to-attributes", {
                attributeId: id,
              })
            ).map((link) => String(link.storesToProductsId)),
          ),
        )
      ).flat();
    }
    if (props.entity === "attribute-keys" && props.id) {
      const links = await this.find("attribute-keys-to-attributes", {
        attributeKeyId: props.id,
      });
      return (
        await Promise.all(
          links.map((link) => this.stockOffers(String(link.attributeId))),
        )
      ).flat();
    }
    if (props.entity === "stores" && props.id) {
      return (await this.find("stores-to-products", { storeId: props.id })).map(
        (offer) => offer.id,
      );
    }
    if (props.entity === "products" && props.id) {
      return (
        await this.find("stores-to-products", { productId: props.id })
      ).map((offer) => offer.id);
    }
    return [];
  }

  async createRecord(
    entity: keyof typeof catalogReadRoutes,
    input: {
      subjectId: string;
      scope?: IMutation["scope"];
      data: Record<string, unknown>;
    },
  ) {
    return this.mutate(
      {
        subjectId: input.subjectId,
        scope: input.scope,
        entity,
        method: "POST",
        data: input.data,
      },
      () => this.createPublic(entity, { data: input.data }),
      async (created) => created,
    );
  }

  async updateRecord(
    entity: keyof typeof catalogReadRoutes,
    input: {
      subjectId: string;
      scope?: IMutation["scope"];
      id: string;
      data: Record<string, unknown>;
      expectedUpdatedAt?: string;
    },
  ) {
    return this.mutate(
      {
        subjectId: input.subjectId,
        scope: input.scope,
        entity,
        method: "PATCH",
        id: input.id,
        data: input.data,
        expectedUpdatedAt: input.expectedUpdatedAt,
      },
      () => this.entity(entity).update({ id: input.id, data: input.data }),
    );
  }

  async deleteRecord(
    entity: keyof typeof catalogReadRoutes,
    input: {
      subjectId: string;
      scope?: IMutation["scope"];
      id: string;
      data?: Record<string, unknown>;
    },
  ) {
    const service = this.entity(entity);
    return this.mutate(
      {
        subjectId: input.subjectId,
        scope: input.scope,
        entity,
        method: "DELETE",
        id: input.id,
        data: input.data ?? {},
      },
      async () => {
        if (!service.delete)
          throw new Error(
            "Configuration error. Catalogue entity cannot be deleted",
          );
        return service.delete({ id: input.id });
      },
    );
  }

  protected async authorize(props: IMutation, previous?: IRecord) {
    const admin = props.operator === true;
    const subjectId = props.subjectId ?? "";
    if (!admin && !subjectId) {
      this.denied();
    }
    const data = { ...previous, ...props.data };
    const creating = props.method === "POST";
    if (props.scope && !admin) {
      const { storeId, offerId, productId, attributeId, parentColumn } =
        props.scope;
      await this.assertOwner(subjectId, "store", storeId);
      if (offerId) await this.assertStoreOffer(subjectId, storeId, offerId);
      if (productId)
        await this.assertOwner(subjectId, "product", productId, false, storeId);
      if (attributeId)
        await this.assertStoreAttribute(subjectId, storeId, attributeId);
      if (
        previous &&
        parentColumn &&
        previous[parentColumn] !== props.data[parentColumn]
      ) {
        this.denied();
      }
      if (
        props.entity === "stores-to-products-to-stores-to-products" &&
        previous &&
        data.targetStoresToProductsId !== previous.targetStoresToProductsId
      )
        this.denied();
      if (
        props.entity === "products-to-attributes" ||
        props.entity === "stores-to-products-to-attributes" ||
        props.entity === "stores-to-attributes"
      ) {
        if (previous && previous.attributeId !== data.attributeId)
          this.denied();
        await this.assertStoreAttribute(
          subjectId,
          storeId,
          String(data.attributeId),
        );
      }
    }
    if (props.entity.startsWith("subjects-to-ecommerce-module-")) {
      if (!admin) {
        this.denied();
      }
      if (creating && data.variant === "owner" && !data.subjectId) {
        throw new Error("Validation error. An owner Subject is required");
      }
      return;
    }
    if (["stores", "products"].includes(props.entity)) {
      if (creating && !admin && props.entity === "products") {
        throw new Error(
          "Permission error. Create a seller product through a store offer",
        );
      }
      if (!creating) {
        await this.assertOwner(
          subjectId,
          props.entity === "stores" ? "store" : "product",
          props.id!,
          admin,
        );
      }
      if (props.entity === "products" && props.method === "DELETE" && !admin) {
        const offers = await this.find("stores-to-products", {
          productId: props.id,
        });
        for (const offer of offers) {
          await this.assertOwner(
            subjectId,
            "store",
            String(offer.storeId),
            false,
          );
        }
      }
      if (
        props.entity === "products" &&
        previous &&
        !admin &&
        (props.method === "DELETE" ||
          ["slug", "type", "kind"].some(
            (field) => data[field] !== previous[field],
          )) &&
        (await this.isPublicationProduct(previous.id))
      ) {
        throw new Error(
          "Permission error. Publication product identity and payment type are fixed",
        );
      }
      return;
    }
    if (props.entity === "attribute-keys") {
      if (!admin) {
        this.denied();
      }
      if (
        previous &&
        ["slug", "field", "type"].some(
          (field) =>
            props.data[field] !== undefined && data[field] !== previous[field],
        ) &&
        (
          await this.find("attribute-keys-to-attributes", {
            attributeKeyId: previous.id,
          })
        ).length
      ) {
        throw new Error(
          "Validation error. An in-use attribute key cannot change its meaning",
        );
      }
      return;
    }
    if (props.entity === "attributes") {
      if (creating && !admin) {
        throw new Error(
          "Permission error. Create catalogue attributes through the scoped seller operation",
        );
      }
      if (props.id) {
        await this.assertAttribute(subjectId, props.id, admin);
      }
      return;
    }
    if (props.entity === "stores-to-products") {
      const previousSettings = previous?.settings as
        IOffer["settings"] | undefined;
      const settings = data.settings as IOffer["settings"] | undefined;
      if (
        !admin &&
        (previousSettings?.walletDeposit || settings?.walletDeposit)
      ) {
        throw new Error(
          "Permission error. Wallet deposits require an administrator",
        );
      }
      for (const storeId of [
        ...new Set(
          [previous?.storeId, data.storeId].filter(Boolean).map(String),
        ),
      ]) {
        await this.assertOwner(subjectId, "store", storeId, admin);
      }
      if (!data.storeId || !data.productId) {
        throw new Error("Validation error. Offer endpoints are required");
      }
      if (
        previous &&
        (data.storeId !== previous.storeId ||
          data.productId !== previous.productId)
      ) {
        throw new Error(
          "Validation error. Offer endpoints cannot be reassigned",
        );
      }
      await this.record("products", String(data.productId));
      if (creating) {
        await this.assertProductSupportsNewOffer(
          subjectId,
          String(data.storeId),
          String(data.productId),
          admin,
        );
      }
      return;
    }
    if (props.entity === "stores-to-products-to-stores-to-products") {
      if (!data.sourceStoresToProductsId || !data.targetStoresToProductsId) {
        throw new Error(
          "Validation error. Service offer endpoints are required",
        );
      }
      for (const link of previous ? [previous, data] : [data]) {
        const source = await this.record(
          "stores-to-products",
          String(link.sourceStoresToProductsId),
        );
        if (link.variant === "fulfilled-by") {
          await this.assertOwner(subjectId, "offer", source.id, admin);
        } else {
          await this.assertOwner(
            subjectId,
            "product",
            String(source.productId),
            admin,
          );
        }
      }
      return;
    }
    for (const [relation, column, type] of [
      ["stores-to-attributes", "storeId", "store"],
      ["products-to-attributes", "productId", "product"],
      ["stores-to-products-to-attributes", "storesToProductsId", "offer"],
    ] as const) {
      if (props.entity !== relation) {
        continue;
      }
      for (const id of [
        ...new Set(
          [previous?.[column], data[column]].filter(Boolean).map(String),
        ),
      ]) {
        await this.assertOwner(subjectId, type, id, admin);
      }
      for (const id of [
        ...new Set(
          [previous?.attributeId, data.attributeId].filter(Boolean).map(String),
        ),
      ]) {
        await this.assertAttribute(subjectId, id, admin);
      }
      if (!data[column] || !data.attributeId) {
        throw new Error(
          "Validation error. Catalogue attribute endpoints are required",
        );
      }
      return;
    }
    if (
      [
        "attribute-keys-to-attributes",
        "attributes-to-billing-module-currencies",
      ].includes(props.entity)
    ) {
      for (const id of [
        ...new Set(
          [previous?.attributeId, data.attributeId].filter(Boolean).map(String),
        ),
      ]) {
        await this.assertAttribute(subjectId, id, admin);
      }
      if (!data.attributeId) {
        throw new Error("Validation error. Attribute endpoint is required");
      }
      return;
    }
    throw new Error("Permission error. Unsupported catalogue mutation");
  }

  async mutate<T>(
    props: IMutation,
    operation: () => Promise<T>,
    createdRecord?: (result: T) => Promise<IRecord | undefined>,
  ): Promise<T> {
    const keys = [
      "ecommerce-catalog",
      props.entity,
      `${props.entity}:${props.id ?? "create"}`,
    ];
    return this.dependencies.repository.withCatalogLock(keys, async () => {
      const current = props.id
        ? await this.record(props.entity, props.id)
        : undefined;
      await this.authorize(props, current);
      if (props.expectedUpdatedAt) {
        const updatedAt = current?.updatedAt;
        const storedTime =
          typeof updatedAt === "string"
            ? Date.parse(updatedAt)
            : Number(updatedAt);
        if (storedTime !== Date.parse(props.expectedUpdatedAt)) {
          throw new Error("Conflict error. Store settings have changed");
        }
      }
      const offerIds = await this.affectedOffers(props, current);
      return this.dependencies.stock.withOfferLocks({ offerIds }, async () => {
        await this.validateStockMutation(props, current, offerIds);
        await this.validateFormulaMutation(props, current);
        const result = await operation();
        const archiving =
          props.entity === "stores-to-products" &&
          props.method === "PATCH" &&
          props.data.variant === "hidden";
        if (!archiving) {
          await this.validateOfferStocks(offerIds);
        }
        if (
          props.method === "POST" &&
          ["stores", "products"].includes(props.entity) &&
          props.subjectId &&
          createdRecord
        ) {
          const created = await createdRecord(result);
          if (created) {
            await this.entity(
              `subjects-to-ecommerce-module-${props.entity}`,
            ).create({
              data: {
                subjectId: props.subjectId,
                [props.entity === "stores"
                  ? "ecommerceModuleStoreId"
                  : "ecommerceModuleProductId"]: created.id,
                variant: "owner",
              },
            });
          }
        }
        return result;
      });
    });
  }

  async mutateBatch<T>(
    mutations: IMutation[],
    operation: () => Promise<T>,
    createdRecords?: (result: T) => Promise<IRecord[]>,
  ): Promise<T> {
    return this.dependencies.repository.withCatalogLock(
      ["ecommerce-catalog"],
      async () => {
        const prepared: {
          mutation: IMutation;
          previous?: IRecord;
          offerIds: string[];
        }[] = [];
        for (const mutation of mutations) {
          const previous = mutation.id
            ? await this.record(mutation.entity, mutation.id)
            : undefined;
          await this.authorize(mutation, previous);
          prepared.push({
            mutation,
            previous,
            offerIds: await this.affectedOffers(mutation, previous),
          });
        }
        const offerIds = [
          ...new Set(prepared.flatMap((item) => item.offerIds)),
        ].sort();
        return this.dependencies.stock.withOfferLocks(
          { offerIds },
          async () => {
            for (const item of prepared) {
              await this.validateStockMutation(
                item.mutation,
                item.previous,
                item.offerIds,
              );
              await this.validateFormulaMutation(item.mutation, item.previous);
            }
            const result = await operation();
            for (const { mutation } of prepared) {
              if (
                mutation.entity === "stores-to-products" &&
                mutation.method === "PATCH" &&
                mutation.id &&
                mutation.data.settings
              ) {
                await this.validateWorkOffer(mutation.id);
              }
            }
            const archived = new Set(
              mutations
                .filter(
                  (mutation) =>
                    mutation.entity === "stores-to-products" &&
                    mutation.method === "PATCH" &&
                    mutation.data.variant === "hidden",
                )
                .map((mutation) => mutation.id),
            );
            await this.validateOfferStocks(
              offerIds.filter((id) => !archived.has(id)),
            );
            const first = mutations[0];
            if (
              first?.method === "POST" &&
              first.subjectId &&
              ["stores", "products"].includes(first.entity) &&
              createdRecords
            ) {
              for (const record of await createdRecords(result)) {
                await this.entity(
                  `subjects-to-ecommerce-module-${first.entity}`,
                ).create({
                  data: {
                    subjectId: first.subjectId,
                    [first.entity === "stores"
                      ? "ecommerceModuleStoreId"
                      : "ecommerceModuleProductId"]: record.id,
                    variant: "owner",
                  },
                });
              }
            }
            return result;
          },
        );
      },
    );
  }

  async findOrCreate<T>(
    props: IMutation,
    operation: () => Promise<T>,
    createdRecord: (result: T) => Promise<IRecord | undefined>,
  ): Promise<T> {
    return this.dependencies.repository.withCatalogLock(
      ["ecommerce-catalog"],
      async () => {
        const records = await this.entity(props.entity).find({
          params: {
            filters: {
              and: Object.entries(props.data).map(([column, value]) => ({
                column,
                method: "eq",
                value: value as string,
              })),
            },
          },
        });
        if (records[0]) {
          return this.mutate(
            { ...props, method: "PATCH", id: records[0].id, data: {} },
            operation,
          );
        }
        return this.mutate(props, operation, createdRecord);
      },
    );
  }

  protected async validateOfferStocks(offerIds: string[]) {
    for (const offerId of [...new Set(offerIds)]) {
      const links = await this.find("stores-to-products-to-attributes", {
        storesToProductsId: offerId,
      });
      let stocks = 0;
      for (const link of links) {
        const attributeId = String(link.attributeId);
        const stockFor = await this.stockOffers(attributeId);
        if (!stockFor.length) {
          continue;
        }
        stocks += 1;
        const owners = await this.attributeOwners(attributeId);
        const currencies = await this.find(
          "attributes-to-billing-module-currencies",
          { attributeId },
        );
        if (stockFor.length !== 1 || owners.length !== 1 || currencies.length) {
          throw new Error(
            "Validation error. Stock must belong exclusively to one offer and has no currency",
          );
        }
        const attribute = await this.record("attributes", attributeId);
        await this.assertStock([offerId], attribute.number);
      }
      if (stocks > 1) {
        throw new Error("Validation error. An offer has only one stock value");
      }
    }
  }

  protected async validateStockMutation(
    props: IMutation,
    previous: IRecord | undefined,
    offerIds: string[],
  ) {
    const data = { ...previous, ...props.data };
    if (
      props.method === "DELETE" &&
      ["stores", "products", "stores-to-products"].includes(props.entity)
    ) {
      if (offerIds.length) {
        if (props.entity !== "products") {
          const productServices = await this.entity(
            "stores-to-products-to-stores-to-products",
          ).find({
            params: {
              filters: {
                and: [
                  {
                    column: "sourceStoresToProductsId",
                    method: "inArray",
                    value: offerIds,
                  },
                  {
                    column: "variant",
                    method: "inArray",
                    value: ["delivery", "add-on"],
                  },
                ],
              },
              limit: 1,
            },
          });
          if (productServices.length) {
            throw new Error(
              "Conflict error. This offer defines product services. Archive the offer or remove those links before deletion",
            );
          }
        }
        const lines = await this.entity(
          "orders-to-products-to-stores-to-products",
        ).find({
          params: {
            filters: {
              and: [{ column: "offerId", method: "inArray", value: offerIds }],
            },
          },
        });
        const references = await this.entity(
          "orders-to-billing-module-payment-intents-to-stores-to-products",
        ).find({
          params: {
            filters: {
              and: [{ column: "offerId", method: "inArray", value: offerIds }],
            },
          },
        });
        if (references.length || lines.length) {
          throw new Error(
            "Conflict error. Used offers must be archived by setting variant to hidden; purchase records remain available",
          );
        }
      }
      const held = await this.dependencies.stock.reservedQuantities({
        offerIds,
      });
      if (Object.values(held).some((quantity) => quantity > 0)) {
        throw new Error(
          "Validation error. Catalogue record has outstanding reservations",
        );
      }
    }
    const unlinking =
      previous &&
      ((props.entity === "stores-to-products-to-attributes" &&
        (data.attributeId !== previous.attributeId ||
          data.storesToProductsId !== previous.storesToProductsId)) ||
        (props.entity === "attribute-keys-to-attributes" &&
          (data.attributeId !== previous.attributeId ||
            data.attributeKeyId !== previous.attributeKeyId)));
    if (
      (props.method === "DELETE" || unlinking) &&
      [
        "attributes",
        "attribute-keys",
        "attribute-keys-to-attributes",
        "stores-to-products-to-attributes",
      ].includes(props.entity) &&
      offerIds.length
    ) {
      const held = await this.dependencies.stock.reservedQuantities({
        offerIds,
      });
      if (Object.values(held).some((quantity) => quantity > 0)) {
        throw new Error(
          "Validation error. Stock cannot be removed while reservations are outstanding",
        );
      }
    }
    if (
      props.entity === "attributes" &&
      props.method !== "DELETE" &&
      offerIds.length
    ) {
      await this.assertStock(offerIds, data.number);
    }
    if (
      props.entity === "stores-to-products-to-attributes" &&
      props.method !== "DELETE"
    ) {
      const stockOffers = await this.stockOffers(String(data.attributeId));
      const keys = await this.find("attribute-keys-to-attributes", {
        attributeId: data.attributeId,
      });
      const stockKey = (
        await Promise.all(
          keys.map((link) =>
            this.record("attribute-keys", String(link.attributeKeyId)),
          ),
        )
      ).some((key) => key.slug === "stock_quantity");
      if (stockKey) {
        if (stockOffers.some((id) => id !== data.storesToProductsId)) {
          throw new Error(
            "Validation error. Stock attributes cannot be shared between offers",
          );
        }
        const existing = await this.find("stores-to-products-to-attributes", {
          storesToProductsId: data.storesToProductsId,
        });
        for (const link of existing) {
          if (
            link.id !== props.id &&
            link.attributeId !== data.attributeId &&
            (await this.stockOffers(String(link.attributeId))).length
          ) {
            throw new Error(
              "Validation error. An offer has only one stock attribute",
            );
          }
        }
        const attribute = await this.record(
          "attributes",
          String(data.attributeId),
        );
        await this.assertStock(
          [String(data.storesToProductsId)],
          attribute.number,
        );
      }
    }
    if (
      props.entity === "attribute-keys-to-attributes" &&
      props.method !== "DELETE"
    ) {
      const key = await this.record(
        "attribute-keys",
        String(data.attributeKeyId),
      );
      if (key.slug === "stock_quantity") {
        if (key.field !== "number") {
          throw new Error(
            "Validation error. Stock key must use a numeric field",
          );
        }
        const links = await this.find("stores-to-products-to-attributes", {
          attributeId: data.attributeId,
        });
        if (links.length > 1) {
          throw new Error(
            "Validation error. Stock attributes cannot be shared between offers",
          );
        }
        const attribute = await this.record(
          "attributes",
          String(data.attributeId),
        );
        await this.assertStock(
          links.map((link) => String(link.storesToProductsId)),
          attribute.number,
        );
      }
    }
  }

  private assertFormulaKey(key: Record<string, unknown>) {
    if (key.slug === "price_formula" && key.field !== "formula") {
      throw new Error("Validation error. Invalid price formula key");
    }
  }

  private async validateFormulaMutation(props: IMutation, previous?: IRecord) {
    if (props.method === "DELETE") {
      return;
    }
    const data = { ...previous, ...props.data };
    if (props.entity === "attribute-keys") {
      this.assertFormulaKey(data);
      return;
    }
    if (props.entity === "attributes") {
      if (props.id) {
        await this.validateFormulaAttribute(props.id, props.data);
      }
      return;
    }
    if (
      ![
        "products-to-attributes",
        "stores-to-attributes",
        "stores-to-products-to-attributes",
        "attributes-to-billing-module-currencies",
        "attribute-keys-to-attributes",
      ].includes(props.entity)
    ) {
      return;
    }
    const attributeId = String(data.attributeId);
    if (props.entity === "attribute-keys-to-attributes") {
      const key = await this.record(
        "attribute-keys",
        String(data.attributeKeyId),
      );
      this.assertFormulaKey(key);
      if (key.slug === "price_formula") {
        const attribute = await this.record("attributes", attributeId);
        if (typeof attribute.formula !== "string") {
          throw new Error("Validation error. A Product formula is required");
        }
        await this.validateProductFormula(attribute.formula, []);
        for (const owner of await this.formulaOwners(attributeId)) {
          await this.assertUniqueOwnerFormula(owner, attributeId);
          await this.validateOwnedFormula(attribute.formula, owner);
        }
      }
      return;
    }
    const keys = await this.attributeKeys(attributeId);
    if (!keys.some(({ slug }) => slug === "price_formula")) {
      return;
    }
    if (
      props.entity !== "products-to-attributes" &&
      props.entity !== "stores-to-products-to-attributes"
    ) {
      throw new Error(
        "Validation error. A price formula belongs to a product or offer and has no currency",
      );
    }
    const owner =
      props.entity === "products-to-attributes"
        ? { type: "product", id: String(data.productId) }
        : { type: "offer", id: String(data.storesToProductsId) };
    const attribute = await this.record("attributes", attributeId);
    if (typeof attribute.formula !== "string") {
      throw new Error("Validation error. A price formula is required");
    }
    await this.formulaOwners(attributeId);
    await this.assertUniqueOwnerFormula(owner, attributeId);
    await this.validateOwnedFormula(attribute.formula, owner);
  }

  private async validateFormulaAttribute(
    id: string,
    data: Record<string, unknown>,
  ) {
    if (data.formula === undefined && data.string == null) {
      return;
    }
    const keys = await this.attributeKeys(id);
    const priceKey = keys.find(({ slug }) => slug === "price_formula");
    if (!priceKey) {
      return;
    }
    this.assertFormulaKey(priceKey);
    const hasIndependentText = keys.some(
      ({ slug, field }) => slug !== "price_formula" && field === "string",
    );
    let expression = data.formula;
    const legacyWrite = expression === undefined;
    if (legacyWrite) {
      if (hasIndependentText || data.string == null) {
        return;
      }
      if (typeof data.string !== "object" || Array.isArray(data.string)) {
        throw new Error("Validation error. Supply one price formula");
      }
      const translations = Object.values(data.string);
      if (
        translations.some((value) => value != null && typeof value !== "string")
      ) {
        throw new Error("Validation error. Supply one price formula");
      }
      const localized = translations.filter(
        (value): value is string =>
          typeof value === "string" && Boolean(value.trim()),
      );
      const formulas = new Set(localized.map((value) => value.trim()));
      if (!formulas.size) {
        delete data.string;
        return;
      }
      if (formulas.size !== 1) {
        throw new Error("Validation error. Supply one price formula");
      }
      [expression] = formulas;
    }
    if (typeof expression !== "string") {
      throw new Error("Validation error. A Product formula is required");
    }
    const formula = expression.trim();
    await this.validateProductFormula(formula, []);
    for (const owner of await this.formulaOwners(id)) {
      await this.validateOwnedFormula(formula, owner);
    }
    data.formula = formula;
    if (legacyWrite) {
      data.string = null;
    } else if (
      !hasIndependentText &&
      data.string &&
      typeof data.string === "object"
    ) {
      data.string = Object.fromEntries(
        Object.entries(data.string).filter(
          ([, value]) =>
            typeof value !== "string" ||
            (value.trim() && value.trim() !== formula),
        ),
      );
    }
  }

  guardHttpAttributeUpdate<T>(
    props: { id: string; data: Record<string, unknown> },
    update: () => Promise<T>,
  ) {
    if (props.data.formula === undefined && props.data.string == null) {
      return update();
    }
    return this.dependencies.repository.withCatalogLock(
      ["ecommerce-catalog", "attributes", `attributes:${props.id}`],
      async () => {
        await this.validateFormulaAttribute(props.id, props.data);
        return update();
      },
    );
  }

  protected async writableStore(subjectId: string, requested?: string) {
    if (requested) {
      await this.assertOwner(subjectId, "store", requested, false);
      return requested;
    }
    const grants = await this.find("subjects-to-ecommerce-module-stores", {
      subjectId,
      variant: "owner",
    });
    const ids = [
      ...new Set(grants.map((grant) => String(grant.ecommerceModuleStoreId))),
    ];
    if (ids.length !== 1) {
      throw new Error("Validation error. Choose a writable store explicitly");
    }
    await this.assertOwner(subjectId, "store", ids[0], false);
    return ids[0];
  }

  protected async key(slug: string, field: string, type: string) {
    const matches = await this.find("attribute-keys", { slug });
    if (
      matches.length > 1 ||
      (matches[0] &&
        (matches[0].field !== field ||
          (slug !== "price_formula" && matches[0].type !== type)))
    ) {
      throw new Error(
        "Validation error. Attribute key configuration conflicts with this value",
      );
    }
    if (matches[0]) {
      return matches[0];
    }
    return this.createPublic("attribute-keys", {
      data: { slug, field, type, title: { en: slug }, adminTitle: slug },
    });
  }

  protected async createAttribute(
    owner: { type: "store" | "product" | "offer"; id: string },
    slug: string,
    field: "number" | "string" | "formula",
    type: string,
    value: string,
    currencyId?: string,
    adminTitle = slug,
  ) {
    const key = await this.key(slug, field, type);
    if (currencyId) {
      await this.record("currencies", currencyId);
    }
    const attribute = await this.createPublic("attributes", {
      data: {
        [field]: field === "string" ? { en: value } : value,
        adminTitle,
      },
    });
    await this.createPublic("attribute-keys-to-attributes", {
      data: { attributeId: attribute.id, attributeKeyId: key.id },
    });
    if (currencyId) {
      await this.createPublic("attributes-to-billing-module-currencies", {
        data: {
          attributeId: attribute.id,
          billingModuleCurrencyId: currencyId,
        },
      });
    }
    const relation =
      owner.type === "offer"
        ? "stores-to-products-to-attributes"
        : owner.type === "product"
          ? "products-to-attributes"
          : "stores-to-attributes";
    const column =
      owner.type === "offer" ? "storesToProductsId" : `${owner.type}Id`;
    await this.createPublic(relation, {
      data: { [column]: owner.id, attributeId: attribute.id },
    });
    return attribute;
  }

  createPriceFormulaAttribute(
    owner: { type: "offer" | "product"; id: string },
    key: "price_formula" | "formula_version",
    value: string,
  ) {
    return this.createAttribute(
      owner,
      key,
      key === "price_formula" ? "formula" : "string",
      "feature",
      value,
    );
  }

  createScopedPrice(
    owner: { type: "product" | "offer"; id: string },
    price: IPriceInput,
    adminTitle?: string,
  ) {
    return this.createAttribute(
      owner,
      "price",
      "number",
      "price",
      price.amount,
      price.currencyId,
      adminTitle,
    );
  }

  createProductInterval(
    productId: string,
    interval: IPublicationProductInterval,
  ) {
    return this.createAttribute(
      { type: "product", id: productId },
      "interval",
      "string",
      "interval",
      interval,
    );
  }

  private catalogName(record: IRecord, language: string) {
    const { title, adminTitle, slug, id } = record;
    const translations =
      title && typeof title === "object"
        ? (title as Record<string, string | undefined>)
        : undefined;
    const fallback = [
      ...Object.values(translations ?? {}),
      adminTitle,
      slug,
    ].find(
      (value): value is string => typeof value === "string" && !!value.trim(),
    );
    const localizedTitle = translations?.[language];
    return (
      (typeof localizedTitle === "string" && localizedTitle.trim()) ||
      getLocalizedText(title, language, fallback?.trim() || id)
    );
  }

  async offerPriceTitles(
    {
      storeId,
      productId,
      language = internationalization.defaultLanguage.code,
    }: IOfferPriceScope,
    prices: IPriceInput[],
  ) {
    const titles = new Map<string, string>();
    if (!prices.length) {
      return titles;
    }
    const [store, product, currencies] = await Promise.all([
      this.record("stores", storeId),
      this.record("products", productId),
      Promise.all(
        prices.map(({ currencyId }) => this.record("currencies", currencyId)),
      ),
    ]);
    const storeName = this.catalogName(store, language);
    const productName = this.catalogName(product, language);
    for (const [index, { amount, currencyId }] of prices.entries()) {
      const currency = currencies[index];
      const { slug } = currency;
      const currencyName =
        typeof slug === "string" && /^[a-z]{3}$/i.test(slug)
          ? slug.toUpperCase()
          : this.catalogName(currency, language);
      titles.set(
        currencyId,
        `${storeName} | ${productName} | ${amount} ${currencyName}`,
      );
    }
    return titles;
  }

  private offerCreationKeys(subjectId: string) {
    return [
      "ecommerce-catalog",
      "attribute-keys",
      "subjects-to-ecommerce-module-stores",
      `subject:${subjectId}`,
    ];
  }

  withOfferCreationLock<T>(subjectId: string, operation: () => Promise<T>) {
    return this.dependencies.repository.withCatalogLock(
      this.offerCreationKeys(subjectId),
      operation,
    );
  }

  async createOffer(props: {
    subjectId: string;
    data: ICatalogCreateOfferInput;
    attachProductRelations?: (
      result: ICatalogCreateOfferResult,
    ) => Promise<void>;
  }): Promise<ICatalogCreateOfferResult> {
    const input = catalogCreateOfferSchema.parse(props.data);
    if (input.settings?.walletDeposit) {
      throw new Error(
        "Permission error. Wallet deposits require an administrator",
      );
    }
    return this.dependencies.repository.withCatalogLock(
      this.offerCreationKeys(props.subjectId),
      async () => {
        const storeId = await this.writableStore(
          props.subjectId,
          input.storeId,
        );
        let product: IRecord;
        if (input.productId) {
          product = await this.record("products", input.productId);
          await this.assertProductSupportsNewOffer(
            props.subjectId,
            storeId,
            product.id,
          );
        } else {
          const { formula, formulaVersion, ...data } = input.product!;
          if (formula) {
            await this.validateProductFormula(formula, []);
          }
          product = await this.createPublic("products", { data });
        }
        const offer = await this.createPublic("stores-to-products", {
          data: {
            storeId,
            productId: product.id,
            variant: input.variant,
            configurationKey: input.configurationKey,
            settings: input.settings,
            sku: randomUUID(),
          },
        });
        const priceTitles = await this.offerPriceTitles(
          { storeId, productId: product.id, language: input.language },
          input.prices,
        );
        for (const price of input.prices) {
          await this.createScopedPrice(
            { type: "offer", id: offer.id },
            price,
            priceTitles.get(price.currencyId),
          );
        }
        if (input.stockQuantity != null) {
          await this.createAttribute(
            { type: "offer", id: offer.id },
            "stock_quantity",
            "number",
            "feature",
            String(input.stockQuantity),
          );
        }
        const expression = input.formula ?? input.product?.formula;
        if (expression) {
          await this.validateProductFormula(expression, []);
          await this.createPriceFormulaAttribute(
            { type: "offer", id: offer.id },
            "price_formula",
            expression,
          );
          await this.createPriceFormulaAttribute(
            { type: "offer", id: offer.id },
            "formula_version",
            input.product?.formulaVersion ??
              (compileTariffFormula(expression).variables.includes(
                "provider_usd",
              )
                ? "2"
                : "1"),
          );
          await this.validateWorkOffer(offer.id);
        }
        const result = {
          product,
          offer,
        } as unknown as ICatalogCreateOfferResult;
        await props.attachProductRelations?.(result);
        return result;
      },
    );
  }

  async setAttribute(props: {
    subjectId: string;
    data: ICatalogSetAttributeInput;
  }) {
    const input = catalogSetAttributeSchema.parse(props.data);
    const isPriceFormula = input.key === "price_formula";
    return this.dependencies.repository.withCatalogLock(
      [
        "ecommerce-catalog",
        "attribute-keys",
        `${input.owner.type}:${input.owner.id}`,
      ],
      async () => {
        await this.assertOwner(
          props.subjectId,
          input.owner.type,
          input.owner.id,
        );
        const offerIds = input.owner.type === "offer" ? [input.owner.id] : [];
        return this.dependencies.stock.withOfferLocks(
          { offerIds },
          async () => {
            if (input.key === "stock_quantity") {
              if (
                input.owner.type !== "offer" ||
                input.field !== "number" ||
                input.currencyId
              ) {
                throw new Error(
                  "Validation error. Stock belongs to exactly one offer and has no currency",
                );
              }
              await this.assertStock(offerIds, input.number);
            }
            const relation =
              input.owner.type === "offer"
                ? "stores-to-products-to-attributes"
                : `${input.owner.type}s-to-attributes`;
            const column =
              input.owner.type === "offer"
                ? "storesToProductsId"
                : `${input.owner.type}Id`;
            const links = await this.find(relation, {
              [column]: input.owner.id,
            });
            let match: IRecord | undefined;
            for (const link of links) {
              const keys = await this.attributeKeys(String(link.attributeId));
              const matchingKey = keys.some(
                (key) =>
                  key.slug === input.key &&
                  key.field === input.field &&
                  (isPriceFormula || key.type === input.type),
              );
              if (!matchingKey) {
                continue;
              }
              const currencies = await this.find(
                "attributes-to-billing-module-currencies",
                { attributeId: link.attributeId },
              );
              if (
                isPriceFormula ||
                (input.currencyId
                  ? currencies.length === 1 &&
                    currencies[0].billingModuleCurrencyId === input.currencyId
                  : currencies.length === 0)
              ) {
                if (match) {
                  throw new Error(
                    "Validation error. Ambiguous catalogue attribute",
                  );
                }
                match = await this.record(
                  "attributes",
                  String(link.attributeId),
                );
              }
            }
            const value = String(input[input.field]);
            if (!match) {
              if (isPriceFormula) {
                await this.validateOwnedFormula(value, input.owner);
              }
              const created = await this.createAttribute(
                input.owner,
                input.key,
                input.field,
                input.type,
                value,
                input.currencyId,
              );
              await this.validateOfferStocks(offerIds);
              return created;
            }
            await this.assertAttribute(props.subjectId, match.id, false);
            if (isPriceFormula) {
              for (const owner of await this.formulaOwners(match.id)) {
                await this.validateOwnedFormula(value, owner);
              }
            }
            const updated = await this.entity("attributes").update({
              id: match.id,
              data: {
                [input.field]: input.field === "string" ? { en: value } : value,
              },
            });
            await this.validateOfferStocks(offerIds);
            return updated;
          },
        );
      },
    );
  }
}
