import { isDeepStrictEqual } from "node:util";
import {
  parseExactMonetaryAmount,
  providerMinorUnits,
} from "@sps/backend-utils";
import {
  publicationProductCreateSchema,
  publicationProductIntervals,
  type IPublicationProduct,
  type IPublicationProductCreateInput,
  type IPublicationProductsContext,
} from "@sps/rbac/models/subject/sdk/model/src/lib/blog-publication-products";
import { publicationRoleVariant } from "@sps/rbac/relations/roles-to-ecommerce-module-products/sdk/model";
import { publicationProductVariant } from "@sps/social/relations/profiles-to-ecommerce-module-products/sdk/model";
import { currencyPrecision } from "@sps/shared-utils";
import type { SubjectServiceDependencies } from "../../index";
import { criteria, inIds } from "../customer-work/utils";

export interface IProfileScope {
  subjectId: string;
  profileId: string;
}

interface IProductScope extends IProfileScope {
  productId: string;
}

type IDependencies = SubjectServiceDependencies<
  "authorPublications" | "ecommerceCatalog" | "repository"
>;

export class Service {
  constructor(protected readonly subject: IDependencies) {}

  protected roleSlug(productId: string) {
    return `publication-product-${productId}`;
  }

  private get profileProducts() {
    return this.subject.modules.social.profilesToEcommerceModuleProducts;
  }

  private get productRoles() {
    return this.subject.module.role.module.rolesToEcommerceModuleProducts;
  }

  async resolveRole(scope: IProductScope): Promise<string> {
    const roles = await this.resolveRoles(scope, [scope.productId]);
    const roleId = roles.get(scope.productId);
    if (!roleId) {
      throw new Error("Not Found error. Publication product is unavailable");
    }
    return roleId;
  }

  async resolveRoles(scope: IProfileScope, productIds: readonly string[]) {
    if (!productIds.length) {
      return new Map<string, string>();
    }
    await this.subject.authorPublications.assertProfile(scope);
    return this.roles(scope, productIds);
  }

  // Provision only on an explicit attachment, inside the article transaction.
  // Concurrent saves in different articles must share the same buyer role.
  async attachRoles(
    scope: IProfileScope,
    productIds: readonly string[],
    added: readonly string[],
  ) {
    if (!added.length) {
      return this.resolveRoles(scope, productIds);
    }
    await this.subject.authorPublications.assertProfile(scope);
    return this.subject.repository.withCatalogLock(
      ["ecommerce-catalog", ...added.map((id) => this.roleSlug(id))],
      () => this.roles(scope, productIds, new Set(added)),
    );
  }

  /** A store offer or an old profile link may have been removed since the sale. */
  async revocationRoles(productIds: readonly string[]) {
    const assignments = await this.productRoleAssignments(productIds, true);
    if (assignments.size !== productIds.length) {
      throw new Error("Conflict error. Publication product role is ambiguous");
    }
    return [...assignments.values()].map(({ roleId }) => roleId);
  }

  private async productRoleAssignments(
    productIds: readonly string[],
    revoking = false,
  ) {
    const result = new Map<string, { roleId: string; variant: string }>();
    if (!productIds.length) {
      return result;
    }
    const assignments = await this.productRoles.find(
      inIds("ecommerceModuleProductId", productIds),
    );
    if (!assignments.length) {
      return result;
    }
    const roleIds = assignments.map(({ roleId }) => roleId);
    const [roles, roleAssignments, legacyLinks] = await Promise.all([
      this.subject.module.role.find(
        inIds("id", roleIds, {
          variant: "default",
          availableOnRegistration: false,
        }),
      ),
      this.productRoles.find(inIds("roleId", roleIds)),
      this.profileProducts.find(
        inIds("ecommerceModuleProductId", productIds, {
          variant: publicationProductVariant,
        }),
      ),
    ]);
    const eligible = new Set(roles.map(({ id }) => id));
    const legacy = new Set(
      legacyLinks.map((link) => link.ecommerceModuleProductId),
    );
    for (const productId of productIds) {
      const links = assignments.filter(
        (link) => link.ecommerceModuleProductId === productId,
      );
      // Older publication products have a single permanent or recurring role.
      // An ordinary product may also grant unrelated benefits.
      const candidates = legacy.has(productId)
        ? links
        : links.filter((link) => link.variant === publicationRoleVariant);
      if (revoking && !candidates.length && links.length === 1) {
        candidates.push(links[0]);
      }
      const [assignment] = candidates;
      if (
        candidates.length === 1 &&
        eligible.has(assignment.roleId) &&
        roleAssignments.filter((row) => row.roleId === assignment.roleId)
          .length === 1
      ) {
        result.set(productId, assignment);
      } else if (candidates.length) {
        throw new Error(
          "Conflict error. Publication product role is ambiguous",
        );
      }
    }
    return result;
  }

  protected async roles(
    scope: IProfileScope,
    productIds: readonly string[],
    added = new Set<string>(),
  ) {
    const result = new Map<string, string>();
    const stores = await this.stores(scope.subjectId);
    const offers = await this.offers(
      stores.map(({ id }) => id),
      productIds,
    );
    const offered = new Set(offers.map(({ productId }) => productId));
    if (!offered.size || (added.size && offered.size !== productIds.length)) {
      return result;
    }
    const [products, assignments] = await Promise.all([
      this.subject.modules.ecommerce.product.find(
        inIds("id", offered, { variant: "default" }),
      ),
      this.productRoleAssignments([...offered]),
    ]);
    for (const product of products) {
      if (product.type !== "one_off" && product.type !== "subscription")
        continue;
      const assignment = assignments.get(product.id);
      if (assignment) {
        if (
          assignment.variant === publicationRoleVariant ||
          assignment.variant ===
            (product.type === "one_off" ? "permanent" : "default")
        ) {
          result.set(product.id, assignment.roleId);
        }
      } else if (added.has(product.id)) {
        const roleId = await this.createRole(
          product.id,
          publicationRoleVariant,
        );
        result.set(product.id, roleId);
      }
    }
    return result;
  }

  private async createRole(productId: string, variant: string) {
    const slug = this.roleSlug(productId);
    const role = await this.subject.module.role.create({
      data: {
        slug,
        title: slug,
        variant: "default",
        availableOnRegistration: false,
      },
    });
    await this.productRoles.create({
      data: { roleId: role.id, ecommerceModuleProductId: productId, variant },
    });
    return role.id;
  }

  protected async stores(subjectId: string) {
    const { admin, ids } =
      await this.subject.ecommerceCatalog.storeScope(subjectId);
    if (!admin && !ids.size) {
      return [];
    }
    const stores = await this.subject.modules.ecommerce.store.find(
      admin ? {} : inIds("id", ids),
    );
    return stores.flatMap(({ id, slug, title, variant }) =>
      variant === "hidden" ? [] : [{ id, slug, title: title ?? {} }],
    );
  }

  private async offers(storeIds: string[], productIds?: readonly string[]) {
    if (!storeIds.length || (productIds && !productIds.length)) {
      return [];
    }
    const filters = inIds("storeId", storeIds, { variant: "default" });
    if (productIds) {
      filters.params.filters.and.push(
        ...inIds("productId", productIds).params.filters.and,
      );
    }
    return this.subject.modules.ecommerce.storesToProducts.find(filters);
  }

  protected async currencies(): Promise<
    IPublicationProductsContext["currencies"]
  > {
    const currencies = await this.subject.modules.billing.currency.find(
      criteria({ variant: "default" }),
    );
    return currencies.flatMap(
      ({ id, slug, title, symbol, minorUnitDigits }) => {
        try {
          const precision = currencyPrecision({ slug, minorUnitDigits });
          return precision <= 8
            ? [{ id, slug, title, symbol, minorUnitDigits: precision }]
            : [];
        } catch {
          return [];
        }
      },
    );
  }

  async list(scope: IProfileScope): Promise<IPublicationProductsContext> {
    await this.subject.authorPublications.assertProfile(scope);
    const [stores, currencies] = await Promise.all([
      this.stores(scope.subjectId),
      this.currencies(),
    ]);
    const products = await this.products(stores.map(({ id }) => id));
    return { products, stores, currencies };
  }

  private async products(
    storeIds: string[],
    productIds?: string[],
  ): Promise<IPublicationProduct[]> {
    const { storesToProducts } = this.subject.modules.ecommerce;
    const ownedOffers = await this.offers(storeIds, productIds);
    if (!ownedOffers.length) {
      return [];
    }
    const catalog = await storesToProducts.catalog.catalog(
      ownedOffers.map(({ id }) => id),
    );
    const result: IPublicationProduct[] = [];
    for (const offer of ownedOffers) {
      const product = catalog.products.get(offer.productId);
      if (
        !product ||
        product.variant !== "default" ||
        (product.type !== "one_off" && product.type !== "subscription")
      ) {
        continue;
      }
      const attributes = catalog.productAttributes.get(product.id) ?? [];
      const intervals = attributes.filter(({ type }) => type === "interval");
      const interval = publicationProductIntervals.find(
        (value) => value === intervals[0]?.text,
      );
      const prices = (catalog.offerAttributes.get(offer.id) ?? []).flatMap(
        (attribute) => {
          if (
            attribute.key !== "price" ||
            attribute.type !== "price" ||
            attribute.number === null ||
            attribute.currencyIds.length !== 1
          ) {
            return [];
          }
          return [
            { currencyId: attribute.currencyIds[0], amount: attribute.number },
          ];
        },
      );
      result.push({
        productId: product.id,
        slug: product.slug,
        title: product.title ?? {},
        type: product.type,
        ...(product.type === "subscription" && { interval }),
        offerId: offer.id,
        storeId: offer.storeId,
        prices,
      });
    }
    return result;
  }

  async create(
    scope: IProfileScope,
    data: IPublicationProductCreateInput,
  ): Promise<IPublicationProduct> {
    const parsed = publicationProductCreateSchema.safeParse(data);
    if (!parsed.success) {
      throw new Error("Validation error. Invalid publication product");
    }
    const input = parsed.data;
    const catalog = this.subject.ecommerceCatalog;
    return catalog.withOfferCreationLock(scope.subjectId, async () => {
      await this.subject.authorPublications.assertProfile(scope);
      await catalog.assertOwner(scope.subjectId, "store", input.storeId, false);
      const store = await this.subject.modules.ecommerce.store.findById({
        id: input.storeId,
      });
      if (!store || store.variant === "hidden") {
        throw new Error("Not Found error. Store is unavailable");
      }
      const currency = await this.subject.modules.billing.currency.findById({
        id: input.currencyId,
      });
      if (!currency || currency.variant !== "default") {
        throw new Error(
          "Validation error. Publication currency is unavailable",
        );
      }
      const precision = currencyPrecision(currency);
      const amount = providerMinorUnits(input.amount, precision);
      parseExactMonetaryAmount(input.amount);
      const slug = `publication-${scope.profileId}-${input.requestId}`;
      const interval =
        input.type === "subscription" ? input.interval : undefined;
      const description = input.description ?? {};
      const [existing] = await this.subject.modules.ecommerce.product.find(
        criteria({ slug }),
      );
      if (existing) {
        const [links, roles, [result]] = await Promise.all([
          this.profileProducts.find(
            criteria({
              profileId: scope.profileId,
              ecommerceModuleProductId: existing.id,
              variant: publicationProductVariant,
            }),
          ),
          this.productRoleAssignments([existing.id]),
          this.products([store.id], [existing.id]),
        ]);
        const price = result?.prices[0];
        if (
          links.length === 1 &&
          roles.get(existing.id)?.variant ===
            (input.type === "one_off" ? "permanent" : "default") &&
          result &&
          result.type === input.type &&
          result.interval === interval &&
          isDeepStrictEqual(result.title, input.title) &&
          isDeepStrictEqual(existing.shortDescription ?? {}, description) &&
          result.prices.length === 1 &&
          price?.currencyId === currency.id &&
          providerMinorUnits(price.amount, precision) === amount
        ) {
          return result;
        }
        throw new Error(
          "Conflict error. Publication product request cannot be replayed",
        );
      }
      const price = { currencyId: currency.id, amount: input.amount };
      const { product, offer } = await catalog.createOffer({
        subjectId: scope.subjectId,
        data: {
          storeId: store.id,
          product: {
            slug,
            title: input.title,
            shortDescription: description,
            kind: "digital",
            type: input.type,
            singleUnitPerOrder: true,
          },
          formula: "unit_price * quantity",
          prices: [price],
        },
        attachProductRelations: async ({ product }) => {
          await this.createRole(
            product.id,
            input.type === "one_off" ? "permanent" : "default",
          );
          await this.profileProducts.create({
            data: {
              profileId: scope.profileId,
              ecommerceModuleProductId: product.id,
              variant: publicationProductVariant,
            },
          });
          if (interval) {
            await catalog.createProductInterval(product.id, interval);
          }
        },
      });
      return {
        productId: product.id,
        slug: product.slug,
        title: product.title ?? {},
        type: input.type,
        ...(interval && { interval }),
        offerId: offer.id,
        storeId: store.id,
        prices: [price],
      };
    });
  }
}
