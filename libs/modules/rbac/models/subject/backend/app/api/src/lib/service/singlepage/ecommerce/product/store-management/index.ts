import { route as attributesRoute } from "@sps/ecommerce/models/attribute/sdk/model";
import { route as attributeKeysToAttributesRoute } from "@sps/ecommerce/relations/attribute-keys-to-attributes/sdk/model";
import { route as attributesToBillingModuleCurrenciesRoute } from "@sps/ecommerce/relations/attributes-to-billing-module-currencies/sdk/model";
import { route as storesToProductsToAttributesRoute } from "@sps/ecommerce/relations/stores-to-products-to-attributes/sdk/model";
import {
  getHttpErrorType,
  localizedDecimalAmount,
  logger,
} from "@sps/backend-utils";
import type { IModel as ICurrency } from "@sps/billing/models/currency/sdk/model";
import type { IModel as IAttribute } from "@sps/ecommerce/models/attribute/sdk/model";
import type { IModel as IProduct } from "@sps/ecommerce/models/product/sdk/model";
import type { IOfferAttribute } from "@sps/ecommerce/relations/stores-to-products/backend/app/api/src/lib/service/singlepage/catalog";
import { Service as Quote } from "@sps/ecommerce/relations/stores-to-products/backend/app/api/src/lib/service/startup/quote";
import type { IModel as IOffer } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import {
  storeProductCreateOfferSchema,
  type IStoreProductCreateOfferInput,
  storeProductOfferVariants,
  storeProductUpdateSchema,
  type IStoreProduct,
  type IStoreProductDetail,
  type IStoreProductList,
  type IStoreProductOffer,
  type IStoreProductOrder,
  type IStoreProductPrice,
  type IStoreProductUpdate,
} from "@sps/rbac/models/subject/sdk/model";
import { STORE_PRODUCT_CREATE_MAX_IMAGES } from "@sps/shared-utils";
import { consistencyContext } from "@sps/shared-backend-api";
import type { Service as Subject } from "../../../index";
import { criteria } from "../../customer-work/utils";
import { Relations } from "../../../../startup/ecommerce/product/store-management/relations";

const pageSize = 20;

interface IProductScope {
  storeId: string;
  productId: string;
}

interface IPriceOwner {
  type: "offer" | "product";
  id: string;
}

type TAttributeValue = Partial<
  Pick<IAttribute, "number" | "string" | "formula" | "adminTitle">
>;

interface IPriceRemoval {
  attributeId: string;
  currencyId: string;
  expectedAmount: string;
}

export class Service {
  constructor(private readonly subject: Subject) {}

  private async storeAccess(subjectId: string, storeId: string) {
    const store = await this.subject.modules.ecommerce.store.findById({
      id: storeId,
    });
    const [access] = store
      ? await this.subject.crmWorkspace.stores(subjectId, store.slug)
      : [];
    if (!access || access.id !== storeId) {
      throw new Error("Permission error. Store catalog access is required");
    }
    return access;
  }

  private async canOwn(
    subjectId: string,
    kind: "store" | "product" | "offer",
    id: string,
  ) {
    try {
      await this.subject.ecommerceCatalog.assertOwner(subjectId, kind, id);
      return true;
    } catch (error) {
      if (getHttpErrorType(error).status !== 403) {
        throw error;
      }
      return false;
    }
  }

  private productSummary(
    product: IProduct,
    offers: IStoreProductOffer[],
    productPrices: IStoreProductPrice[],
  ): IStoreProduct {
    const {
      id,
      slug,
      title,
      adminTitle,
      shortDescription,
      description,
      kind,
      type,
      updatedAt,
    } = product;
    return {
      product: {
        id,
        slug,
        title,
        adminTitle,
        shortDescription,
        description,
        kind,
        type,
        updatedAt: updatedAt.toISOString(),
      },
      offers,
      productPrices,
    };
  }

  private prices(
    attributes: IOfferAttribute[],
    currencies: Map<string, ICurrency>,
    editable: boolean,
    legacyPrice?: "editable" | "read-only",
  ) {
    const priceAttributes = attributes.filter(({ type }) => type === "price");
    const prices = new Map<string, IStoreProductPrice>();
    for (const attribute of priceAttributes) {
      const [currencyId] = attribute.currencyIds;
      const currency = currencies.get(currencyId);
      if (attribute.currencyIds.length !== 1 || !currency) {
        continue;
      }
      let amount: string | null | undefined;
      if (attribute.field === "number") {
        amount = attribute.number;
      } else if (legacyPrice && attribute.field === "string") {
        amount = localizedDecimalAmount(
          Object.values(attribute.localizedText ?? { en: attribute.text }),
        );
      }
      if (amount == null) {
        continue;
      }
      const currencyPrices = priceAttributes.filter((price) =>
        price.currencyIds.includes(currencyId),
      );
      const attributeUses = attributes.filter(({ id }) => id === attribute.id);
      prices.set(`${attribute.id}:${currencyId}`, {
        attributeId: attribute.id,
        currencyId,
        currencyTitle: currency.title,
        currencySymbol: currency.symbol,
        amount,
        editable:
          editable &&
          (attribute.field === "number" || legacyPrice === "editable") &&
          currencyPrices.length === 1 &&
          attributeUses.length === 1 &&
          amount.length <= 100 &&
          /^(0|[1-9]\d*)(\.\d{1,8})?$/.test(amount),
      });
    }
    return [...prices.values()];
  }

  private async offerSummaries(
    offers: IOffer[],
    editableOffers = new Set<string>(),
    editableProductId?: string,
  ) {
    const grouped = new Map<string, IStoreProductOffer[]>();
    const productPrices = new Map<string, IStoreProductPrice[]>();
    if (!offers.length) {
      return {
        grouped,
        productPrices,
        offerAttributes: new Map<string, IOfferAttribute[]>(),
        productAttributes: new Map<string, IOfferAttribute[]>(),
      };
    }
    const ecommerce = this.subject.modules.ecommerce;
    const catalog = await ecommerce.storesToProducts.catalog.catalog(
      offers.map(({ id }) => id),
    );
    const currencies = new Map(
      catalog.currencies.map((currency) => [currency.id, currency]),
    );
    const unitPricedProducts = new Set<string>();
    for (const offer of offers) {
      const { id, sku, variant, configurationKey, productId, settings } = offer;
      const editable = editableOffers.has(id);
      const unitPricing = Quote.supportsUnitPricing(offer, catalog);
      if (unitPricing) {
        unitPricedProducts.add(productId);
      }
      const prices = this.prices(
        catalog.offerAttributes.get(id) ?? [],
        currencies,
        editable,
        unitPricing ? "editable" : undefined,
      );
      const attributes = catalog.offerAttributes.get(id) ?? [];
      const expression = Quote.offerFormula(attributes);
      const metered = settings.workPaymentMode === "metered";
      const workCurrencyId = metered
        ? Quote.workCurrencyId(attributes)
        : undefined;
      const summaries = grouped.get(productId) ?? [];
      summaries.push({
        id,
        sku,
        variant,
        configurationKey,
        ...(settings.closedForNewOrders && { closedForNewOrders: true }),
        billingMode: metered ? "formula" : "fixed",
        ...(workCurrencyId && { workCurrencyId }),
        ...(editable && {
          priceFormula: { expression: expression ?? null, editable },
        }),
        ...(editable && { settings }),
        editable,
        prices,
      });
      grouped.set(productId, summaries);
    }
    for (const productId of grouped.keys()) {
      productPrices.set(
        productId,
        this.prices(
          catalog.productAttributes.get(productId) ?? [],
          currencies,
          editableProductId === productId,
          unitPricedProducts.has(productId) ? "read-only" : undefined,
        ),
      );
    }
    return {
      grouped,
      productPrices,
      offerAttributes: catalog.offerAttributes,
      productAttributes: catalog.productAttributes,
    };
  }

  async list(
    subjectId: string,
    storeId: string,
    offset: number,
    limit = pageSize,
    search?: string,
  ): Promise<IStoreProductList> {
    const access = await this.storeAccess(subjectId, storeId);
    const offerVariants = storeProductOfferVariants(access.canReadCosts);
    const { items: page, total } =
      await this.subject.catalogRead.storeCatalogProducts({
        storeId,
        offerVariants,
        offset,
        limit,
        search,
      });
    if (!page.length) {
      return { items: [], total };
    }
    const offers = await this.subject.modules.ecommerce.storesToProducts.find({
      params: {
        filters: {
          and: [
            { column: "storeId", method: "eq", value: storeId },
            {
              column: "productId",
              method: "inArray",
              value: page.map(({ id }) => id),
            },
            { column: "variant", method: "inArray", value: offerVariants },
          ],
        },
        orderBy: { and: [{ column: "id", method: "asc" }] },
      },
    });
    const { grouped, productPrices } = await this.offerSummaries(offers);
    return {
      items: page.map((product) =>
        this.productSummary(
          product,
          grouped.get(product.id) ?? [],
          productPrices.get(product.id) ?? [],
        ),
      ),
      total,
      nextOffset: offset + limit < total ? offset + limit : undefined,
    };
  }

  private async relatedOrders(scope: IProductScope, offset: number) {
    const orders = await this.subject.storeOrdersRead.storeCatalogProductOrders(
      {
        ...scope,
        offset,
        limit: pageSize + 1,
      },
    );
    const page = orders.slice(0, pageSize);
    return {
      items: page.map(({ createdAt, ...order }): IStoreProductOrder => ({
        ...order,
        createdAt: createdAt.toISOString(),
      })),
      nextOffset: orders.length > pageSize ? offset + pageSize : undefined,
    };
  }

  async detail(
    subjectId: string,
    scope: IProductScope,
    ordersOffset?: number,
    includeRelations = false,
  ): Promise<IStoreProductDetail> {
    const { detail } = await this.readDetail(
      subjectId,
      scope,
      ordersOffset,
      includeRelations,
    );
    return detail;
  }

  private async productWorkflow(scope: IProductScope) {
    const { crm, ecommerce } = this.subject.modules;
    const funnelId =
      await ecommerce.storesToProductsToCrmModuleFunnels.forProduct(scope);
    const options: { id: string; slug: string; title: string }[] = [];
    let offset: number | undefined = 0;
    while (offset !== undefined) {
      const page = await ecommerce.storesToCrmModuleFunnels.list({
        storeId: scope.storeId,
        kind: "individual-service",
        offset,
      });
      for (const funnel of page.items) {
        if (!funnel.definition.maintenanceSourceId)
          options.push({
            id: funnel.id,
            slug: funnel.slug,
            title: funnel.name,
          });
      }
      offset = page.nextOffset;
    }
    return { funnelId, options };
  }

  private async readDetail(
    subjectId: string,
    scope: IProductScope,
    ordersOffset?: number,
    includeRelations = false,
  ) {
    const access = await this.storeAccess(subjectId, scope.storeId);
    const ecommerce = this.subject.modules.ecommerce;
    const allOffers = await ecommerce.storesToProducts.find({
      ...criteria({ productId: scope.productId }),
      params: {
        ...criteria({ productId: scope.productId }).params,
        orderBy: { and: [{ column: "id", method: "asc" }] },
      },
    });
    const offerVariants = storeProductOfferVariants(access.canReadCosts);
    const offers = allOffers.filter(
      ({ storeId, variant }) =>
        storeId === scope.storeId && offerVariants.includes(variant),
    );
    const product = offers.length
      ? await ecommerce.product.findById({ id: scope.productId })
      : null;
    if (!product) {
      throw new Error("Not Found error. Product is unavailable in this store");
    }
    const canEdit =
      access.canManageCatalog &&
      (await this.canOwn(subjectId, "store", scope.storeId));
    const sharedProduct = allOffers.some(
      ({ storeId }) => storeId !== scope.storeId,
    );
    const canEditProduct =
      canEdit &&
      !sharedProduct &&
      (await this.canEditStoreProduct(subjectId, product.id, allOffers));
    const editableOffers = new Set<string>();
    if (canEdit) {
      const permissions = await Promise.all(
        offers.map(({ id }) => this.canOwn(subjectId, "offer", id)),
      );
      for (const [index, offer] of offers.entries()) {
        if (permissions[index]) {
          editableOffers.add(offer.id);
        }
      }
    }
    const canReadRelatedWork =
      ordersOffset !== undefined && access.canManageTasks;
    const [
      { grouped, productPrices, offerAttributes, productAttributes },
      orders,
      relations,
      funnels,
      workflow,
    ] = await Promise.all([
      this.offerSummaries(
        offers,
        editableOffers,
        canEditProduct ? product.id : undefined,
      ),
      canReadRelatedWork ? this.relatedOrders(scope, ordersOffset) : undefined,
      includeRelations
        ? new Relations(this.subject).read(
            product.id,
            offers,
            canEditProduct,
            editableOffers,
          )
        : undefined,
      canReadRelatedWork
        ? this.subject.crmWorkspace.productFunnels(subjectId, scope)
        : undefined,
      canEdit &&
      product.kind === "service" &&
      product.type === "one_off" &&
      offers.some((offer) => !offer.settings.closedForNewOrders)
        ? this.productWorkflow(scope)
        : undefined,
    ]);
    const attributes = productAttributes.get(product.id) ?? [];
    const formulas = attributes.filter(({ key }) => key === "price_formula");
    const versions = attributes.filter(({ key }) => key === "formula_version");
    const [formula] = formulas;
    const [formulaVersion] = versions;
    const canEditFormula =
      canEdit &&
      !sharedProduct &&
      !allOffers.some(({ settings }) => settings.walletDeposit) &&
      formulas.length <= 1 &&
      (!formula ||
        (formula.field === "formula" && formula.currencyIds.length === 0)) &&
      versions.length <= 1 &&
      (!formulaVersion || formulaVersion.field === "string");
    const detail: IStoreProductDetail = {
      ...this.productSummary(
        product,
        grouped.get(product.id) ?? [],
        productPrices.get(product.id) ?? [],
      ),
      canEditProduct,
      sharedProduct,
      ...(canEdit && {
        priceFormula: {
          expression:
            formulas.length === 1 && formula.field === "formula"
              ? formula.formula?.trim() || null
              : null,
          editable: canEditFormula,
        },
      }),
      orders,
      funnels,
      workflow,
      relations,
    };
    return { detail, allOffers, formula, formulaVersion, offerAttributes };
  }

  private async canEditStoreProduct(
    subjectId: string,
    productId: string,
    offers: IOffer[],
  ) {
    if (await this.canOwn(subjectId, "product", productId)) {
      return true;
    }
    if (offers.some(({ settings }) => settings.walletDeposit)) {
      return false;
    }
    // Older single-store products have no separate product owner grant.
    const grants =
      await this.subject.module.subjectsToEcommerceModuleProducts.find(
        criteria({ ecommerceModuleProductId: productId, variant: "owner" }),
      );
    return grants.length === 0;
  }

  private async updateAttributeValue(
    owner: IPriceOwner,
    attributeId: string,
    value: TAttributeValue,
  ) {
    const ecommerce = this.subject.modules.ecommerce;
    const [offers, products, stores] = await Promise.all([
      ecommerce.storesToProductsToAttributes.find(criteria({ attributeId })),
      ecommerce.productsToAttributes.find(criteria({ attributeId })),
      ecommerce.storesToAttributes.find(criteria({ attributeId })),
    ]);
    const matches =
      owner.type === "offer"
        ? offers.filter(
            ({ storesToProductsId }) => storesToProductsId === owner.id,
          )
        : products.filter(({ productId }) => productId === owner.id);
    if (matches.length !== 1) {
      throw new Error("Conflict error. The attribute changed");
    }
    if (offers.length + products.length + stores.length === 1) {
      const updated = await ecommerce.attribute.update({
        id: attributeId,
        data: value,
      });
      if (!updated) {
        throw new Error("Conflict error. The attribute changed");
      }
      return;
    }
    const [original, keys, currencies] = await Promise.all([
      ecommerce.attribute.findById({ id: attributeId }),
      ecommerce.attributeKeysToAttributes.find(criteria({ attributeId })),
      ecommerce.attributesToBillingModuleCurrencies.find(
        criteria({ attributeId }),
      ),
    ]);
    const canCopyKeys =
      keys.length === 1 || (keys.length > 1 && value.formula !== undefined);
    if (!original || !canCopyKeys || currencies.length > 1) {
      throw new Error("Conflict error. The attribute changed");
    }
    const { id, slug, createdAt, updatedAt, ...data } = original;
    const copy = await ecommerce.attribute.create({
      data: { ...data, ...value },
    });
    const paths = [attributesRoute + "/" + copy.id];
    for (const { attributeKeyId } of keys) {
      const keyLink = await ecommerce.attributeKeysToAttributes.create({
        data: { attributeId: copy.id, attributeKeyId },
      });
      paths.push(attributeKeysToAttributesRoute + "/" + keyLink.id);
    }
    if (currencies[0]) {
      const currencyLink =
        await ecommerce.attributesToBillingModuleCurrencies.create({
          data: {
            attributeId: copy.id,
            billingModuleCurrencyId: currencies[0].billingModuleCurrencyId,
          },
        });
      paths.push(
        attributesToBillingModuleCurrenciesRoute + "/" + currencyLink.id,
      );
    }
    await this.subject.protectedContent.issueRecordPermissions(paths);
    const associations =
      owner.type === "offer"
        ? ecommerce.storesToProductsToAttributes
        : ecommerce.productsToAttributes;
    const updated = await associations.update({
      id: matches[0].id,
      data: { attributeId: copy.id },
    });
    if (!updated) {
      throw new Error("Conflict error. The attribute changed");
    }
  }

  private async savePriceFormula(
    owner: IPriceOwner,
    expression: string,
    formula?: IOfferAttribute,
    formulaVersion?: IOfferAttribute,
  ) {
    const { ecommerceCatalog } = this.subject;
    const formulaChanged = expression !== formula?.formula?.trim();
    const versionMissing = !formulaVersion?.text?.trim();
    if (!formulaChanged && !versionMissing) {
      return;
    }
    if (!formulaVersion) {
      await ecommerceCatalog.createPriceFormulaAttribute(
        owner,
        "formula_version",
        "1",
      );
    } else if (versionMissing) {
      const version = await this.subject.modules.ecommerce.attribute.findById({
        id: formulaVersion.id,
      });
      if (!version) {
        throw new Error("Conflict error. The price formula changed");
      }
      await this.updateAttributeValue(owner, version.id, {
        string: { ...version.string, en: "1" },
      });
    }
    await ecommerceCatalog.validateProductFormula(
      expression,
      owner.type === "product" ? [owner.id] : [],
    );
    if (!formulaChanged) {
      return;
    }
    if (formula) {
      await this.updateAttributeValue(owner, formula.id, {
        formula: expression,
      });
    } else {
      await ecommerceCatalog.createPriceFormulaAttribute(
        owner,
        "price_formula",
        expression,
      );
    }
  }

  private async addPrices(
    owner: IPriceOwner,
    offers: IStoreProductOffer[],
    prices: { currencyId: string; amount: string }[],
    adminTitles?: Map<string, string>,
  ) {
    if (!prices.length) {
      return;
    }
    const catalog =
      await this.subject.modules.ecommerce.storesToProducts.catalog.catalog(
        offers.map(({ id }) => id),
      );
    const attributes =
      owner.type === "offer"
        ? catalog.offerAttributes
        : catalog.productAttributes;
    const existing = new Set(
      (attributes.get(owner.id) ?? [])
        .filter(({ type }) => type === "price")
        .flatMap(({ currencyIds }) => currencyIds),
    );
    for (const price of prices) {
      if (existing.has(price.currencyId)) {
        throw new Error(
          "Conflict error. A price already exists in that currency",
        );
      }
      await this.subject.ecommerceCatalog.createScopedPrice(
        owner,
        price,
        adminTitles?.get(price.currencyId),
      );
    }
  }

  private async removePrices(
    owner: IPriceOwner,
    prices: IStoreProductPrice[],
    changes: IPriceRemoval[],
    newPriceCount = 0,
  ) {
    if (!changes.length) {
      return;
    }
    const removed = new Set<string>();
    for (const change of changes) {
      const price = prices.find(
        ({ attributeId, currencyId }) =>
          attributeId === change.attributeId &&
          currencyId === change.currencyId,
      );
      if (
        !price?.editable ||
        price.amount !== change.expectedAmount ||
        removed.has(price.attributeId)
      ) {
        throw new Error(
          "Conflict error. The price changed. Reload it before saving",
        );
      }
      removed.add(price.attributeId);
    }
    if (
      !newPriceCount &&
      !prices.some(
        ({ attributeId, editable }) => editable && !removed.has(attributeId),
      )
    ) {
      throw new Error("Validation error. Retain at least one price");
    }
    const ecommerce = this.subject.modules.ecommerce;
    const association =
      owner.type === "offer"
        ? ecommerce.storesToProductsToAttributes
        : ecommerce.productsToAttributes;
    const ownerColumn =
      owner.type === "offer" ? "storesToProductsId" : "productId";
    for (const attributeId of removed) {
      const [link] = await association.find(
        criteria({ [ownerColumn]: owner.id, attributeId }),
      );
      if (!link) {
        throw new Error(
          "Conflict error. The price changed. Reload it before saving",
        );
      }
      await association.delete({ id: link.id });
    }
  }

  private async validateWorkOfferPrices(
    offer: IStoreProductOffer,
    changed: { currencyId: string }[],
    removed: IPriceRemoval[],
  ) {
    if (!changed.length && !removed.length) {
      return;
    }
    if (offer.billingMode === "formula") {
      await this.subject.ecommerceCatalog.validateWorkOffer(offer.id);
    } else if (offer.settings?.workPaymentMode === "fixed-result") {
      await this.validateWorkPayment(offer.id);
    }
  }

  private async validateWorkPayment(offerId: string) {
    try {
      await this.subject.modules.ecommerce.storesToProducts.workPricing(
        offerId,
      );
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.startsWith("Configuration error. ")
      ) {
        throw new Error(
          error.message.replace("Configuration error. ", "Validation error. "),
        );
      }
      throw error;
    }
  }

  private async updateWorkPayment(
    subjectId: string,
    scope: IProductScope,
    current: IStoreProductDetail,
    offer: IStoreProductOffer,
    changes: NonNullable<
      NonNullable<IStoreProductUpdate["offer"]>["workPayment"]
    >,
  ) {
    const { ecommerce } = this.subject.modules;
    const settings = offer.settings ?? {};
    if ((settings.workPaymentMode ?? null) !== changes.expectedMode) {
      throw new Error("Conflict error. The offer payment terms changed");
    }
    if (
      settings.walletDeposit ||
      current.product.kind !== "service" ||
      current.product.type !== "one_off"
    ) {
      throw new Error("Validation error. Select a one-time service offer");
    }
    const { workPaymentMode, ...otherSettings } = settings;
    if (changes.mode === "checkout") {
      if (offer.billingMode === "formula") {
        throw new Error("Validation error. The offer uses a metered formula");
      }
      await ecommerce.storesToProducts.update({
        id: offer.id,
        data: {
          settings: otherSettings,
        },
      });
      return;
    }

    if (
      changes.reserveUsd !== undefined ||
      changes.markupPercent !== undefined
    ) {
      const catalog = await ecommerce.storesToProducts.catalog.catalog(
        offer.id,
      );
      const usd = catalog.currencies.find(({ slug }) => slug === "usd");
      if (changes.reserveUsd !== undefined) {
        const key = "work_request_reserve_usd";
        const existing = (
          catalog.storeAttributes.get(scope.storeId) ?? []
        ).find((attribute) => attribute.key === key);
        await this.subject.ecommerceCatalog.setAttribute({
          subjectId,
          data: {
            owner: { type: "store", id: scope.storeId },
            key,
            field: "number",
            type: existing?.type === "price" ? "price" : "feature",
            number: changes.reserveUsd,
            currencyId: existing?.currencyIds[0],
          },
        });
      }
      if (changes.markupPercent !== undefined && changes.mode === "metered") {
        const key = "work_markup_percent";
        const rows = (catalog.storeAttributes.get(scope.storeId) ?? []).filter(
          (attribute) => attribute.key === key,
        );
        const existing =
          rows.find(
            ({ currencyIds }) =>
              currencyIds.length === 1 && currencyIds[0] === usd?.id,
          ) ?? rows.find(({ currencyIds }) => !currencyIds.length);
        await this.subject.ecommerceCatalog.setAttribute({
          subjectId,
          data: {
            owner: { type: "store", id: scope.storeId },
            key,
            field: "number",
            type: existing?.type === "price" ? "price" : "feature",
            number: changes.markupPercent,
            currencyId: existing?.currencyIds[0],
          },
        });
      }
    }
    await ecommerce.storesToProducts.update({
      id: offer.id,
      data: {
        settings: {
          ...otherSettings,
          standalone: true,
          workPaymentMode: changes.mode,
        },
      },
    });
    await this.validateWorkPayment(offer.id);
  }

  private async updateTranslations(
    product: IStoreProduct["product"],
    changes: NonNullable<IStoreProductUpdate["translations"]>,
  ) {
    if (product.updatedAt !== changes.expectedUpdatedAt) {
      throw new Error(
        "Conflict error. The product changed. Reload it before saving",
      );
    }
    const data: Partial<
      Pick<IProduct, "title" | "shortDescription" | "description">
    > = {};
    for (const [language, values] of Object.entries(changes.entries)) {
      for (const field of [
        "title",
        "shortDescription",
        "description",
      ] as const) {
        if (values[field] !== undefined) {
          data[field] = {
            ...(data[field] ?? product[field]),
            [language]: values[field],
          };
        }
      }
    }
    if (
      data.title &&
      !Object.values(data.title).some((title) => title?.trim())
    ) {
      throw new Error("Validation error. Keep at least one product name");
    }
    const updated = await this.subject.modules.ecommerce.product.update({
      id: product.id,
      data,
    });
    if (!updated) {
      throw new Error("Conflict error. The product changed");
    }
  }

  private async attachOfferAttributes(
    storeId: string,
    offerId: string,
    attributeIds: string[],
    canReadCosts: boolean,
  ) {
    if (!attributeIds.length) {
      return;
    }
    const available = await this.subject.storeCatalogDirectories.findAttributes(
      storeId,
      attributeIds,
      canReadCosts,
    );
    const ids = new Set(available.map(({ id }) => id));
    if (attributeIds.some((id) => !ids.has(id))) {
      throw new Error(
        "Not Found error. Attribute is unavailable for assignment",
      );
    }
    const links = this.subject.modules.ecommerce.storesToProductsToAttributes;
    const existing = await links.find(
      criteria({ storesToProductsId: offerId }),
    );
    const linked = new Set(existing.map(({ attributeId }) => attributeId));
    for (const attributeId of attributeIds) {
      if (!linked.has(attributeId)) {
        const link = await links.create({
          data: { storesToProductsId: offerId, attributeId },
        });
        await this.subject.protectedContent.issueRecordPermissions([
          storesToProductsToAttributesRoute + "/" + link.id,
        ]);
      }
    }
  }

  async createOffer(
    subjectId: string,
    input: IStoreProductCreateOfferInput,
    images: File[] = [],
  ) {
    const {
      categoryIds = [],
      attributeIds = [],
      ...data
    } = storeProductCreateOfferSchema.parse(input);
    if (!categoryIds.length && !attributeIds.length && !images.length) {
      return this.subject.ecommerceCatalog.createOffer({ subjectId, data });
    }
    if (
      (!data.product && (categoryIds.length || images.length)) ||
      images.length > STORE_PRODUCT_CREATE_MAX_IMAGES
    ) {
      throw new Error("Validation error. Invalid new product selection");
    }
    return this.subject.ecommerceCatalog.createOffer({
      subjectId,
      data,
      attachProductRelations: async ({ product, offer }) => {
        const access = await this.storeAccess(subjectId, offer.storeId);
        if (!access.canManageCatalog) {
          throw new Error(
            "Permission error. Store catalog management is required",
          );
        }
        await this.attachOfferAttributes(
          offer.storeId,
          offer.id,
          attributeIds,
          access.canReadCosts,
        );
        const relations = new Relations(this.subject);
        for (const categoryId of categoryIds) {
          await relations.attachCategory(product.id, categoryId);
        }
        for (const file of images) {
          const stored =
            await this.subject.modules.fileStorage.file.storePublicImage(file);
          consistencyContext.getStore()?.rollbackEffects?.push(stored.discard);
          await relations.attachImage(product.id, stored.entity.id);
        }
      },
    });
  }

  async uploadImage(subjectId: string, scope: IProductScope, file: File) {
    let discard: (() => Promise<void>) | undefined;
    try {
      const result = await this.subject.repository.withCatalogLock(
        ["ecommerce-catalog"],
        async () => {
          const current = await this.detail(subjectId, scope);
          if (!current.canEditProduct) {
            throw new Error(
              "Permission error. Product images cannot be edited for this store",
            );
          }
          const stored =
            await this.subject.modules.fileStorage.file.storePublicImage(file);
          discard = stored.discard;
          await new Relations(this.subject).attachImage(
            scope.productId,
            stored.entity.id,
          );
          return this.detail(subjectId, scope, undefined, true);
        },
      );
      return result;
    } catch (error) {
      await discard?.().catch((cleanupError) => {
        logger.error(
          "Failed to discard a product image after its product association could not be saved",
          cleanupError,
        );
      });
      throw error;
    }
  }

  async update(
    subjectId: string,
    scope: IProductScope,
    input: IStoreProductUpdate,
    includeRelations = false,
  ): Promise<IStoreProductDetail> {
    const changes = storeProductUpdateSchema.parse(input);
    const ecommerce = this.subject.modules.ecommerce;
    const { stock } = this.subject.ecommerceCatalog.dependencies;
    const catalogLocks = ["ecommerce-catalog"];
    if (changes.offer?.workPayment) {
      catalogLocks.push("attribute-keys");
    }
    return this.subject.repository.withCatalogLock(catalogLocks, async () => {
      const {
        detail: current,
        allOffers,
        formula,
        formulaVersion,
        offerAttributes,
      } = await this.readDetail(subjectId, scope);
      const offer =
        changes.offer &&
        current.offers.find(({ id }) => id === changes.offer?.id);
      const relation = changes.relation;
      const relationOfferId =
        relation && "offerId" in relation ? relation.offerId : undefined;
      const relationOffer = relationOfferId
        ? current.offers.find(({ id }) => id === relationOfferId)
        : undefined;
      const productCommerce =
        changes.productPrices.length > 0 ||
        changes.productNewPrices.length > 0 ||
        (relation?.kind === "remove-price" && relation.owner === "product");
      if (
        (changes.product ||
          changes.translations ||
          productCommerce ||
          (relation && !relationOfferId)) &&
        !current.canEditProduct
      ) {
        throw new Error(
          "Permission error. This product's description cannot be edited for this store",
        );
      }
      if (
        (changes.offer && !offer?.editable) ||
        (relationOfferId && !relationOffer?.editable)
      ) {
        throw new Error(
          "Permission error. This offer cannot be edited for this store",
        );
      }
      if (changes.workflow && !current.workflow) {
        throw new Error(
          "Permission error. This store product's funnel cannot be edited",
        );
      }
      const formulaOfferId = changes.priceFormula?.offerId;
      const formulaOffer = current.offers.find(
        ({ id }) => id === formulaOfferId,
      );
      const selectedFormula = formulaOfferId
        ? formulaOffer?.priceFormula
        : current.priceFormula;
      if (changes.priceFormula && !selectedFormula?.editable) {
        throw new Error(
          "Permission error. This product's price formula cannot be edited for this store",
        );
      }
      const affectsProductOffers =
        (changes.priceFormula && !formulaOfferId) ||
        productCommerce ||
        (relation && !relationOfferId);
      const scopedOffers = changes.priceFormula ? allOffers : current.offers;
      const offerIds = affectsProductOffers
        ? scopedOffers.map(({ id }) => id)
        : [offer?.id, relationOffer?.id, formulaOfferId].filter(
            (id) => id !== undefined,
          );
      return stock.withOfferLocks({ offerIds }, async () => {
        if (changes.priceFormula) {
          if (changes.priceFormula.expected !== selectedFormula?.expression) {
            throw new Error(
              "Conflict error. The price formula changed. Reload it before saving",
            );
          }
          const rows = formulaOfferId
            ? (offerAttributes.get(formulaOfferId) ?? [])
            : [];
          await this.savePriceFormula(
            formulaOfferId
              ? { type: "offer", id: formulaOfferId }
              : { type: "product", id: scope.productId },
            changes.priceFormula.expression,
            formulaOfferId
              ? rows.find(({ key }) => key === "price_formula")
              : formula,
            formulaOfferId
              ? rows.find(({ key }) => key === "formula_version")
              : formulaVersion,
          );
        }
        if (changes.product) {
          const {
            expectedUpdatedAt,
            language,
            title,
            shortDescription,
            description,
          } = changes.product;
          await this.updateTranslations(current.product, {
            expectedUpdatedAt,
            entries: { [language]: { title, shortDescription, description } },
          });
        }
        if (changes.translations) {
          await this.updateTranslations(current.product, changes.translations);
        }
        const productOwner: IPriceOwner = {
          type: "product",
          id: current.product.id,
        };
        for (const price of changes.productPrices) {
          const existing = current.productPrices.find(
            ({ attributeId, currencyId }) =>
              attributeId === price.attributeId &&
              currencyId === price.currencyId,
          );
          if (!existing?.editable || existing.amount !== price.expectedAmount) {
            throw new Error(
              "Conflict error. The price changed. Reload it before saving",
            );
          }
          await this.updateAttributeValue(productOwner, existing.attributeId, {
            number: price.amount,
          });
        }
        await this.addPrices(
          productOwner,
          current.offers,
          changes.productNewPrices,
        );
        if (changes.offer && offer) {
          const { sku, prices, newPrices, removedPrices, workPayment } =
            changes.offer;
          const offerOwner: IPriceOwner = { type: "offer", id: offer.id };
          const removals = [...removedPrices];
          if (
            relation?.kind === "remove-price" &&
            relationOffer?.id === offer.id
          ) {
            removals.push(relation);
          }
          const priceTitles =
            await this.subject.ecommerceCatalog.offerPriceTitles(
              {
                ...scope,
                language: changes.language ?? changes.product?.language,
              },
              [...prices, ...newPrices],
            );
          if (sku) {
            if (sku.expected !== offer.sku) {
              throw new Error(
                "Conflict error. The SKU changed. Reload it before saving",
              );
            }
            const [used] = await ecommerce.storesToProducts.find(
              criteria({ sku: sku.value }),
            );
            if (used && used.id !== offer.id) {
              throw new Error("Conflict error. The SKU is already in use");
            }
            const updated = await ecommerce.storesToProducts.update({
              id: offer.id,
              data: { sku: sku.value },
            });
            if (!updated) {
              throw new Error("Conflict error. The offer changed");
            }
          }
          const attributes = offerAttributes.get(offer.id) ?? [];
          for (const price of prices) {
            const existing = offer.prices.find(
              ({ attributeId, currencyId }) =>
                attributeId === price.attributeId &&
                currencyId === price.currencyId,
            );
            const attribute = attributes.find(
              ({ id }) => id === price.attributeId,
            );
            if (
              !existing?.editable ||
              existing.amount !== price.expectedAmount ||
              !attribute
            ) {
              throw new Error(
                "Conflict error. The price changed. Reload it before saving",
              );
            }
            const value: TAttributeValue = {
              adminTitle: priceTitles.get(price.currencyId),
            };
            if (attribute.field === "string") {
              const localized = attribute.localizedText ?? {
                en: attribute.text,
              };
              value.string = Object.fromEntries(
                Object.entries(localized).map(([language, amount]) => [
                  language,
                  amount?.trim() ? price.amount : amount,
                ]),
              );
            } else {
              value.number = price.amount;
            }
            await this.updateAttributeValue(
              offerOwner,
              existing.attributeId,
              value,
            );
          }
          await this.addPrices(offerOwner, [offer], newPrices, priceTitles);
          await this.removePrices(
            offerOwner,
            offer.prices,
            removals,
            newPrices.length,
          );
          if (workPayment) {
            await this.updateWorkPayment(
              subjectId,
              scope,
              current,
              offer,
              workPayment,
            );
          } else {
            await this.validateWorkOfferPrices(
              offer,
              [...prices, ...newPrices],
              removals,
            );
          }
        }
        if (relation?.kind === "remove-price") {
          if (relationOffer && relationOffer.id !== offer?.id) {
            await this.removePrices(
              { type: "offer", id: relationOffer.id },
              relationOffer.prices,
              [relation],
            );
            await this.validateWorkOfferPrices(relationOffer, [], [relation]);
          } else if (!relationOffer) {
            await this.removePrices(
              productOwner,
              current.productPrices,
              [relation],
              changes.productNewPrices.length,
            );
          }
        } else if (relation?.kind === "attach-attribute") {
          const access = await this.storeAccess(subjectId, scope.storeId);
          await this.attachOfferAttributes(
            scope.storeId,
            relation.offerId,
            [relation.attributeId],
            access.canReadCosts,
          );
        } else if (relation) {
          const owner = relationOffer
            ? { type: "offer" as const, id: relationOffer.id }
            : productOwner;
          await new Relations(this.subject).update(
            current.product.id,
            relation,
            (id, value) => this.updateAttributeValue(owner, id, value),
          );
        }
        if (changes.workflow) {
          await ecommerce.storesToProductsToCrmModuleFunnels.assign({
            ...scope,
            ...changes.workflow,
          });
        }
        if (formulaOfferId)
          await this.subject.ecommerceCatalog.validateWorkOffer(formulaOfferId);
        return this.detail(subjectId, scope, undefined, includeRelations);
      });
    });
  }
}
