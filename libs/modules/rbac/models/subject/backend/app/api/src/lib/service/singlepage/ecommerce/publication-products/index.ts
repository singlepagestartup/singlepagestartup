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
  "authorPublications" | "ecommerceCatalog"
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
    if (productIds.length) {
      await this.subject.authorPublications.assertProfile(scope);
    }
    return this.roles(scope, productIds);
  }

  /** A profile link may have been removed since the product was sold. */
  async revocationRoles(productIds: readonly string[]) {
    const assignments = await this.productRoleAssignments(productIds);
    if (assignments.size !== productIds.length) {
      throw new Error("Conflict error. Publication product role is ambiguous");
    }
    return [...assignments.values()].map(({ roleId }) => roleId);
  }

  private async productRoleAssignments(productIds: readonly string[]) {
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
    const [roles, roleAssignments] = await Promise.all([
      this.subject.module.role.find(
        inIds("id", roleIds, {
          variant: "default",
          availableOnRegistration: false,
        }),
      ),
      this.productRoles.find(inIds("roleId", roleIds)),
    ]);
    const eligible = new Set(roles.map(({ id }) => id));
    for (const assignment of assignments) {
      const { roleId, ecommerceModuleProductId } = assignment;
      if (
        eligible.has(roleId) &&
        assignments.filter(
          (row) => row.ecommerceModuleProductId === ecommerceModuleProductId,
        ).length === 1 &&
        roleAssignments.filter((row) => row.roleId === roleId).length === 1
      ) {
        result.set(ecommerceModuleProductId, assignment);
      }
    }
    return result;
  }

  protected async roles(scope: IProfileScope, productIds: readonly string[]) {
    const result = new Map<string, string>();
    if (!productIds.length) {
      return result;
    }
    const productId = "ecommerceModuleProductId";
    const [products, profiles, owners, assignments] = await Promise.all([
      this.subject.modules.ecommerce.product.find(inIds("id", productIds)),
      this.profileProducts.find(
        inIds(productId, productIds, { variant: publicationProductVariant }),
      ),
      this.subject.module.subjectsToEcommerceModuleProducts.find(
        inIds(productId, productIds, { variant: "owner" }),
      ),
      this.productRoleAssignments(productIds),
    ]);
    for (const product of products) {
      if (
        product.kind !== "digital" ||
        (product.type !== "one_off" && product.type !== "subscription")
      ) {
        continue;
      }
      const authors = profiles.filter((link) => link[productId] === product.id);
      const productOwners = owners.filter(
        (link) => link[productId] === product.id,
      );
      const assignment = assignments.get(product.id);
      if (
        authors.length !== 1 ||
        authors[0].profileId !== scope.profileId ||
        productOwners.length !== 1 ||
        productOwners[0].subjectId !== scope.subjectId ||
        assignment?.variant !==
          (product.type === "one_off" ? "permanent" : "default")
      ) {
        continue;
      }
      result.set(product.id, assignment.roleId);
    }
    return result;
  }

  protected async stores(subjectId: string) {
    const ownership = this.subject.module.subjectsToEcommerceModuleStores;
    const grants = await ownership.find(
      criteria({ subjectId, variant: "owner" }),
    );
    if (!grants.length) {
      return [];
    }
    const storeIds = grants.map((link) => link.ecommerceModuleStoreId);
    const [stores, allOwners] = await Promise.all([
      this.subject.modules.ecommerce.store.find(inIds("id", storeIds)),
      ownership.find(
        inIds("ecommerceModuleStoreId", storeIds, { variant: "owner" }),
      ),
    ]);
    return stores.flatMap(({ id, slug, title, variant }) => {
      const owners = allOwners.filter(
        (grant) => grant.ecommerceModuleStoreId === id,
      );
      if (
        variant === "hidden" ||
        owners.length !== 1 ||
        owners[0].subjectId !== subjectId
      ) {
        return [];
      }
      return [{ id, slug, title: title ?? {} }];
    });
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
    const [links, stores, currencies] = await Promise.all([
      this.profileProducts.find(
        criteria({
          profileId: scope.profileId,
          variant: publicationProductVariant,
        }),
      ),
      this.stores(scope.subjectId),
      this.currencies(),
    ]);
    const products = await this.products(
      scope,
      links.map((link) => link.ecommerceModuleProductId),
      stores.map(({ id }) => id),
    );
    return { products, stores, currencies };
  }

  private async products(
    scope: IProfileScope,
    productIds: string[],
    storeIds: string[],
  ): Promise<IPublicationProduct[]> {
    if (!productIds.length || !storeIds.length) {
      return [];
    }
    const { storesToProducts } = this.subject.modules.ecommerce;
    const [roles, offers] = await Promise.all([
      this.roles(scope, productIds),
      storesToProducts.find(inIds("productId", productIds)),
    ]);
    const ownedStores = new Set(storeIds);
    const ownedOffers = offers.filter(
      ({ productId, storeId }) =>
        roles.has(productId) &&
        ownedStores.has(storeId) &&
        offers.filter((offer) => offer.productId === productId).length === 1,
    );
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
        (product.type !== "one_off" && product.type !== "subscription")
      ) {
        continue;
      }
      const attributes = catalog.productAttributes.get(product.id) ?? [];
      const intervals = attributes.filter(({ type }) => type === "interval");
      const interval = publicationProductIntervals.find(
        (value) => value === intervals[0]?.text,
      );
      if (
        product.type === "subscription" &&
        (intervals.length !== 1 || !interval)
      ) {
        continue;
      }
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
        const [result] = await this.products(scope, [existing.id], [store.id]);
        const price = result?.prices[0];
        if (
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
          const slug = this.roleSlug(product.id);
          const role = await this.subject.module.role.create({
            data: {
              slug,
              title: slug,
              variant: "default",
              availableOnRegistration: false,
            },
          });
          await this.profileProducts.create({
            data: {
              profileId: scope.profileId,
              ecommerceModuleProductId: product.id,
              variant: publicationProductVariant,
            },
          });
          await this.productRoles.create({
            data: {
              roleId: role.id,
              ecommerceModuleProductId: product.id,
              variant: input.type === "one_off" ? "permanent" : "default",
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
