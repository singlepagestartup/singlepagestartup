import type { Service as Subject } from "../../index";

import {
  reservedCatalogKeySlugs,
  sensitiveCatalogKeySlugPattern,
  type IStoreCatalogDirectoryItem,
  type TStoreCatalogDirectoryKind,
} from "@sps/rbac/models/subject/sdk/model/src/lib/store-catalog-directories";
import { storeProductOfferVariants } from "@sps/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog";
import {
  and,
  count,
  countDistinct,
  eq,
  exists,
  inArray,
  ne,
  notExists,
  notInArray,
  type SQL,
  type SQLWrapper,
  or,
  sql,
} from "drizzle-orm";

interface IStoreCatalogPage {
  storeId: string;
  offerVariants: string[];
  limit: number;
  offset: number;
  search?: string;
}

export class Service {
  private readonly sources;
  constructor(protected readonly subject: Subject) {
    this.sources = {
      actor: subject.readProjection("actor_records"),
      storeGrant: subject.module.subjectsToEcommerceModuleStores.readProjection(
        "store_grant_records",
      ),
      profile: subject.modules.social.profile.readProjection("profile_records"),
      subjectProfile:
        subject.module.subjectsToSocialModuleProfiles.readProjection(
          "subject_profile_records",
        ),
      ecommerceProduct: subject.modules.ecommerce.product.readProjection(
        "ecommerce_product_records",
      ),
      category:
        subject.modules.ecommerce.category.readProjection("category_records"),
      attribute:
        subject.modules.ecommerce.attribute.readProjection("attribute_records"),
      attributeKey: subject.modules.ecommerce.attributeKey.readProjection(
        "attribute_key_records",
      ),
      keyAttribute:
        subject.modules.ecommerce.attributeKeysToAttributes.readProjection(
          "key_attribute_records",
        ),
      attributeCurrency:
        subject.modules.ecommerce.attributesToBillingModuleCurrencies.readProjection(
          "attribute_currency_records",
        ),
      storeAttribute:
        subject.modules.ecommerce.storesToAttributes.readProjection(
          "store_attribute_records",
        ),
      productAttribute:
        subject.modules.ecommerce.productsToAttributes.readProjection(
          "product_attribute_records",
        ),
      offerAttribute:
        subject.modules.ecommerce.storesToProductsToAttributes.readProjection(
          "offer_attribute_records",
        ),
      ecommerceOffer: subject.modules.ecommerce.storesToProducts.readProjection(
        "ecommerce_offer_records",
      ),
    };
  }

  async storeProductCounts(storeIds: string[], costVisibleStoreIds: string[]) {
    await this.sources.ecommerceOffer.track({
      and: [{ column: "storeId", method: "inArray", value: storeIds }],
    });
    await this.sources.ecommerceProduct.track();
    return this.subject.readQueries
      .select({
        storeId: this.sources.ecommerceOffer.records.storeId,
        count: countDistinct(this.sources.ecommerceProduct.records.id),
      })
      .from(this.sources.ecommerceOffer.records)
      .innerJoin(
        this.sources.ecommerceProduct.records,
        and(
          eq(
            this.sources.ecommerceProduct.records.id,
            this.sources.ecommerceOffer.records.productId,
          ),
        ),
      )
      .where(
        and(
          inArray(this.sources.ecommerceOffer.records.storeId, storeIds),
          or(
            inArray(
              this.sources.ecommerceOffer.records.variant,
              storeProductOfferVariants(false),
            ),
            and(
              inArray(
                this.sources.ecommerceOffer.records.storeId,
                costVisibleStoreIds,
              ),
              inArray(
                this.sources.ecommerceOffer.records.variant,
                storeProductOfferVariants(true),
              ),
            ),
          ),
        ),
      )
      .groupBy(this.sources.ecommerceOffer.records.storeId);
  }

  private async visibleStoreEmployees(
    storeIds: string[],
    employeeVariants: string[],
  ) {
    await this.sources.storeGrant.track({
      and: [
        {
          column: "ecommerceModuleStoreId",
          method: "inArray",
          value: storeIds,
        },
      ],
    });
    await this.sources.storeGrant.track({
      and: [{ column: "variant", method: "eq", value: "assistant" }],
    });
    await this.sources.actor.track();
    await this.sources.subjectProfile.track();
    await this.sources.profile.track();

    const staff = this.subject.readQueries
      .select({
        storeId: this.sources.storeGrant.records.ecommerceModuleStoreId,
        subjectId: this.sources.storeGrant.records.subjectId,
        agent:
          sql<boolean>`bool_or(${this.sources.storeGrant.records.variant} = 'crm-agent')`.as(
            "agent",
          ),
      })
      .from(this.sources.storeGrant.records)
      .where(
        and(
          inArray(
            this.sources.storeGrant.records.ecommerceModuleStoreId,
            storeIds,
          ),
          inArray(this.sources.storeGrant.records.variant, employeeVariants),
        ),
      )
      .groupBy(
        this.sources.storeGrant.records.ecommerceModuleStoreId,
        this.sources.storeGrant.records.subjectId,
      )
      .as("staff");

    const assistant = this.subject.readQueries
      .select({ id: this.sources.storeGrant.records.id })
      .from(this.sources.storeGrant.records)
      .where(
        and(
          eq(
            this.sources.storeGrant.records.subjectId,
            this.sources.actor.records.id,
          ),
          eq(this.sources.storeGrant.records.variant, "assistant"),
        ),
      );
    const profile = this.subject.readQueries
      .select({
        title: this.sources.profile.records.title,
        subtitle: this.sources.profile.records.subtitle,
        slug: this.sources.profile.records.slug,
        variant: this.sources.profile.records.variant,
        adminTitle: this.sources.profile.records.adminTitle,
        matches: sql<number>`count(*) over ()`.as("matches"),
      })
      .from(this.sources.subjectProfile.records)
      .innerJoin(
        this.sources.profile.records,
        and(
          eq(
            this.sources.profile.records.id,
            this.sources.subjectProfile.records.socialModuleProfileId,
          ),
        ),
      )
      .where(
        and(
          eq(
            this.sources.subjectProfile.records.subjectId,
            this.sources.actor.records.id,
          ),
          eq(this.sources.subjectProfile.records.variant, "default"),
          sql`(${this.sources.profile.records.variant} = 'artificial-intelligence') = ${staff.agent}`,
        ),
      )
      .orderBy(
        this.sources.subjectProfile.records.createdAt,
        this.sources.subjectProfile.records.id,
      )
      .limit(1)
      .as("employee_profile");

    const name = sql<string>`coalesce(nullif(${profile.title}->>'ru', ''), nullif(${profile.title}->>'en', ''), nullif(${profile.adminTitle}, ''), ${this.sources.actor.records.slug})`;
    return this.subject.readQueries
      .select({
        storeId: staff.storeId,
        id: this.sources.actor.records.id,
        agent: staff.agent,
        name: name.as("employee_name"),
        subjectSlug: sql<string>`${this.sources.actor.records.slug}`.as(
          "subject_slug",
        ),
        profileTitle: profile.title,
        profileSubtitle: profile.subtitle,
        profileSlug: profile.slug,
        profileVariant: profile.variant,
      })
      .from(staff)
      .innerJoin(
        this.sources.actor.records,
        and(eq(this.sources.actor.records.id, staff.subjectId)),
      )
      .leftJoinLateral(
        profile,
        or(eq(staff.agent, false), eq(profile.matches, 1)),
      )
      .where(
        or(
          and(
            eq(staff.agent, true),
            eq(this.sources.actor.records.variant, "agent"),
            notExists(assistant),
          ),
          and(
            eq(staff.agent, false),
            ne(this.sources.actor.records.variant, "agent"),
            sql`${name} <> ''`,
          ),
        ),
      )
      .as("visible_staff");
  }

  async storeEmployeeCounts(storeIds: string[], employeeVariants: string[]) {
    const staff = await this.visibleStoreEmployees(storeIds, employeeVariants);
    return this.subject.readQueries
      .select({ storeId: staff.storeId, count: count() })
      .from(staff)
      .groupBy(staff.storeId);
  }

  async storeEmployees(input: {
    storeId: string;
    employeeVariants: string[];
    offset: number;
    limit: number;
    search?: string;
  }) {
    const staff = await this.visibleStoreEmployees(
      [input.storeId],
      input.employeeVariants,
    );
    const search = input.search?.trim();
    const matches = search
      ? or(
          sql`strpos(lower(${staff.name}), lower(${search})) > 0`,
          sql`strpos(lower(${staff.subjectSlug}), lower(${search})) > 0`,
          sql`strpos(lower(${staff.profileSlug}), lower(${search})) > 0`,
          sql`exists (select 1 from jsonb_each_text(${staff.profileTitle}) as title where strpos(lower(title.value), lower(${search})) > 0)`,
        )
      : undefined;
    const [rows, [summary]] = await Promise.all([
      this.subject.readQueries
        .select()
        .from(staff)
        .where(matches)
        .orderBy(staff.id)
        .limit(input.limit)
        .offset(input.offset),
      this.subject.readQueries
        .select({ total: count() })
        .from(staff)
        .where(matches),
    ]);
    const items = rows.map(
      ({
        id,
        name,
        agent,
        profileVariant,
        profileTitle,
        profileSubtitle,
        profileSlug,
      }) => ({
        id,
        name,
        kind: agent ? ("ai" as const) : ("human" as const),
        ...(profileVariant !== null &&
          profileSlug !== null && {
            profile: {
              variant: profileVariant,
              title: profileTitle,
              subtitle: profileSubtitle,
              slug: profileSlug,
            },
          }),
      }),
    );
    const nextOffset = input.offset + items.length;
    return {
      items,
      total: summary.total,
      nextOffset: nextOffset < summary.total ? nextOffset : undefined,
    };
  }

  async lockCatalogDirectoryVersion(
    kind: TStoreCatalogDirectoryKind,
    id: string,
  ) {
    const source = {
      categories: this.sources.category,
      "attribute-keys": this.sources.attributeKey,
      attributes: this.sources.attribute,
    }[kind];
    const table = source.records;
    await source.track({
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [record] = await this.subject.readQueries
      .select({ updatedAt: table.updatedAt })
      .from(table)
      .where(and(eq(table.id, id)))
      .for("update");
    return record?.updatedAt.toISOString();
  }

  private catalogKeyFilter() {
    return and(
      eq(this.sources.attributeKey.records.variant, "default"),
      eq(this.sources.attributeKey.records.type, "feature"),
      inArray(this.sources.attributeKey.records.field, ["string", "number"]),
      notInArray(
        this.sources.attributeKey.records.slug,
        reservedCatalogKeySlugs,
      ),
      sql`${this.sources.attributeKey.records.slug} !~* ${sensitiveCatalogKeySlugPattern.source}`,
    );
  }

  private catalogSearch(
    search: string | undefined,
    text: SQLWrapper[],
    localized: SQLWrapper[],
  ) {
    if (!search) {
      return undefined;
    }
    return or(
      ...text.map(
        (field) => sql`strpos(lower(${field}), lower(${search})) > 0`,
      ),
      ...localized.map(
        (field) => sql`exists (
        select 1 from jsonb_each_text(${field}) as translation
        where strpos(lower(translation.value), lower(${search})) > 0
      )`,
      ),
    );
  }

  async storeCatalogDirectory(input: {
    kind: TStoreCatalogDirectoryKind;
    storeId: string;
    canReadCosts: boolean;
    offset: number;
    limit: number;
    search?: string;
    ids?: string[];
  }): Promise<{ items: IStoreCatalogDirectoryItem[]; total: number }> {
    const { kind, storeId, ids, search, offset, limit } = input;
    if (ids && !ids.length) {
      return { items: [], total: 0 };
    }
    if (kind !== "attributes") {
      const selection =
        kind === "categories"
          ? this.sources.category
          : this.sources.attributeKey;
      const table = selection.records;
      await selection.track();
      const visible = and(
        kind === "categories"
          ? eq(this.sources.category.records.variant, "default")
          : this.catalogKeyFilter(),
        ids ? inArray(table.id, ids) : undefined,
        this.catalogSearch(
          search,
          [table.slug, table.adminTitle],
          [table.title],
        ),
      );
      const [items, [row]] = await Promise.all([
        this.subject.readQueries
          .select({
            id: table.id,
            slug: table.slug,
            adminTitle: table.adminTitle,
            title: table.title,
            ...(kind === "attribute-keys" && {
              field: this.sources.attributeKey.records.field,
            }),
          })
          .from(table)
          .where(and(visible))
          .orderBy(table.adminTitle, table.id)
          .limit(limit)
          .offset(offset),
        this.subject.readQueries
          .select({ total: count() })
          .from(table)
          .where(and(visible)),
      ]);
      return { items, total: row.total };
    }

    for (const table of [
      this.sources.attribute,
      this.sources.attributeKey,
      this.sources.keyAttribute,
      this.sources.storeAttribute,
      this.sources.productAttribute,
      this.sources.offerAttribute,
      this.sources.attributeCurrency,
      this.sources.ecommerceOffer,
    ]) {
      await table.track();
    }
    const visibleOffer = and(
      eq(this.sources.ecommerceOffer.records.storeId, storeId),
      inArray(
        this.sources.ecommerceOffer.records.variant,
        storeProductOfferVariants(input.canReadCosts),
      ),
    );
    const inStore = this.subject.readQueries
      .select({ id: this.sources.storeAttribute.records.id })
      .from(this.sources.storeAttribute.records)
      .where(
        and(
          eq(
            this.sources.storeAttribute.records.attributeId,
            this.sources.attribute.records.id,
          ),
          eq(this.sources.storeAttribute.records.storeId, storeId),
        ),
      );
    const inProduct = this.subject.readQueries
      .select({ id: this.sources.productAttribute.records.id })
      .from(this.sources.productAttribute.records)
      .innerJoin(
        this.sources.ecommerceOffer.records,
        and(
          eq(
            this.sources.ecommerceOffer.records.productId,
            this.sources.productAttribute.records.productId,
          ),
        ),
      )
      .where(
        and(
          eq(
            this.sources.productAttribute.records.attributeId,
            this.sources.attribute.records.id,
          ),
          visibleOffer,
        ),
      );
    const inOffer = this.subject.readQueries
      .select({ id: this.sources.offerAttribute.records.id })
      .from(this.sources.offerAttribute.records)
      .innerJoin(
        this.sources.ecommerceOffer.records,
        and(
          eq(
            this.sources.ecommerceOffer.records.id,
            this.sources.offerAttribute.records.storesToProductsId,
          ),
        ),
      )
      .where(
        and(
          eq(
            this.sources.offerAttribute.records.attributeId,
            this.sources.attribute.records.id,
          ),
          visibleOffer,
        ),
      );
    const keyCount = this.subject.readQueries
      .select({ total: count() })
      .from(this.sources.keyAttribute.records)
      .where(
        and(
          eq(
            this.sources.keyAttribute.records.attributeId,
            this.sources.attribute.records.id,
          ),
        ),
      );
    const currency = this.subject.readQueries
      .select({ id: this.sources.attributeCurrency.records.id })
      .from(this.sources.attributeCurrency.records)
      .where(
        and(
          eq(
            this.sources.attributeCurrency.records.attributeId,
            this.sources.attribute.records.id,
          ),
        ),
      );
    const visible = and(
      eq(this.sources.attribute.records.variant, "default"),
      this.catalogKeyFilter(),
      sql`(${keyCount}) = 1`,
      notExists(currency),
      or(exists(inStore), exists(inProduct), exists(inOffer)),
      ids ? inArray(this.sources.attribute.records.id, ids) : undefined,
      this.catalogSearch(
        search,
        [
          this.sources.attribute.records.slug,
          this.sources.attribute.records.adminTitle,
          this.sources.attributeKey.records.slug,
          this.sources.attributeKey.records.adminTitle,
          sql`case when ${this.sources.attributeKey.records.field} = 'number' then ${this.sources.attribute.records.number}::text end`,
        ],
        [
          sql`case when ${this.sources.attributeKey.records.field} = 'string' then ${this.sources.attribute.records.string} end`,
          this.sources.attributeKey.records.title,
        ],
      ),
    );
    const entries = this.subject.readQueries
      .select({
        id: this.sources.attribute.records.id,
        slug: this.sources.attribute.records.slug,
        adminTitle: this.sources.attribute.records.adminTitle,
        number: this.sources.attribute.records.number,
        text: this.sources.attribute.records.string,
        field: this.sources.attributeKey.records.field,
        keyId: sql<string>`${this.sources.attributeKey.records.id}`.as(
          "key_id",
        ),
        keyAdminTitle:
          sql<string>`${this.sources.attributeKey.records.adminTitle}`.as(
            "key_admin_title",
          ),
        keyTranslations: this.sources.attributeKey.records.title,
      })
      .from(this.sources.attribute.records)
      .innerJoin(
        this.sources.keyAttribute.records,
        and(
          eq(
            this.sources.keyAttribute.records.attributeId,
            this.sources.attribute.records.id,
          ),
        ),
      )
      .innerJoin(
        this.sources.attributeKey.records,
        and(
          eq(
            this.sources.attributeKey.records.id,
            this.sources.keyAttribute.records.attributeKeyId,
          ),
        ),
      )
      .where(and(visible))
      .as("directory_attributes");
    const [rows, [row]] = await Promise.all([
      this.subject.readQueries
        .select()
        .from(entries)
        .orderBy(entries.adminTitle, entries.id)
        .limit(limit)
        .offset(offset),
      this.subject.readQueries.select({ total: count() }).from(entries),
    ]);
    const items = rows.map(
      ({ number, text, keyAdminTitle, keyTranslations, ...entry }) => ({
        ...entry,
        keyTitle: keyAdminTitle,
        keyTranslations,
        value: entry.field === "number" ? number : text,
      }),
    );
    return { items, total: row.total };
  }

  async storeCatalogProducts(input: IStoreCatalogPage) {
    const { storeId, offerVariants, search } = input;
    await this.sources.ecommerceOffer.track({
      and: [{ column: "storeId", method: "eq", value: storeId }],
    });
    await this.sources.ecommerceProduct.track();

    const belongsToStore = this.subject.readQueries
      .select({ id: this.sources.ecommerceOffer.records.id })
      .from(this.sources.ecommerceOffer.records)
      .where(
        and(
          eq(
            this.sources.ecommerceOffer.records.productId,
            this.sources.ecommerceProduct.records.id,
          ),
          eq(this.sources.ecommerceOffer.records.storeId, storeId),
          inArray(this.sources.ecommerceOffer.records.variant, offerVariants),
        ),
      );
    const matches = search
      ? or(
          sql`strpos(lower(${this.sources.ecommerceProduct.records.slug}), lower(${search})) > 0`,
          sql`strpos(lower(${this.sources.ecommerceProduct.records.adminTitle}), lower(${search})) > 0`,
          sql`exists (
            select 1 from jsonb_each_text(${this.sources.ecommerceProduct.records.title}) as title
            where strpos(lower(title.value), lower(${search})) > 0
          )`,
        )
      : undefined;
    const visible = and(exists(belongsToStore), matches);
    const [items, [row]] = await Promise.all([
      this.subject.readQueries
        .select({ id: this.sources.ecommerceProduct.records.id })
        .from(this.sources.ecommerceProduct.records)
        .where(and(visible))
        .orderBy(this.sources.ecommerceProduct.records.id)
        .limit(input.limit)
        .offset(input.offset),
      this.subject.readQueries
        .select({ total: count() })
        .from(this.sources.ecommerceProduct.records)
        .where(and(visible)),
    ]);
    const products = items.length
      ? await this.subject.modules.ecommerce.product.find({
          params: {
            filters: {
              and: [
                {
                  column: "id",
                  method: "inArray",
                  value: items.map((item) => item.id),
                },
              ],
            },
            orderBy: { and: [{ column: "id", method: "asc" }] },
          },
        })
      : [];
    return { items: products, total: row.total };
  }
}
