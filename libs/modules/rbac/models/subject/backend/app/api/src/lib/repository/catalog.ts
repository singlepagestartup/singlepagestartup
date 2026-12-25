import { activeRecord, trackRepositoryRead } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as StoreGrant } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/backend/repository/database";
import { Table as Profile } from "@sps/social/models/profile/backend/repository/database";
import { Table as SubjectProfile } from "@sps/rbac/relations/subjects-to-social-module-profiles/backend/repository/database";
import { Table as EcommerceProduct } from "@sps/ecommerce/models/product/backend/repository/database";
import { Table as Category } from "@sps/ecommerce/models/category/backend/repository/database";
import { Table as Attribute } from "@sps/ecommerce/models/attribute/backend/repository/database";
import { Table as AttributeKey } from "@sps/ecommerce/models/attribute-key/backend/repository/database";
import { Table as KeyAttribute } from "@sps/ecommerce/relations/attribute-keys-to-attributes/backend/repository/database";
import { Table as AttributeCurrency } from "@sps/ecommerce/relations/attributes-to-billing-module-currencies/backend/repository/database";
import { Table as StoreAttribute } from "@sps/ecommerce/relations/stores-to-attributes/backend/repository/database";
import { Table as ProductAttribute } from "@sps/ecommerce/relations/products-to-attributes/backend/repository/database";
import { Table as OfferAttribute } from "@sps/ecommerce/relations/stores-to-products-to-attributes/backend/repository/database";
import {
  reservedCatalogKeySlugs,
  sensitiveCatalogKeySlugPattern,
  type IStoreCatalogDirectoryItem,
  type TStoreCatalogDirectoryKind,
} from "@sps/rbac/models/subject/sdk/model/src/lib/store-catalog-directories";
import { Table as EcommerceOffer } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";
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
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
interface IStoreCatalogPage {
  storeId: string;
  offerVariants: string[];
  limit: number;
  offset: number;
  search?: string;
}

export class CatalogQueries {
  constructor(private readonly db: PostgresJsDatabase<any>) {}

  async storeProductCounts(storeIds: string[], costVisibleStoreIds: string[]) {
    await trackRepositoryRead(EcommerceOffer, this.db, {
      and: [{ column: "storeId", method: "inArray", value: storeIds }],
    });
    await trackRepositoryRead(EcommerceProduct, this.db);
    return this.db
      .select({
        storeId: EcommerceOffer.storeId,
        count: countDistinct(EcommerceProduct.id),
      })
      .from(EcommerceOffer)
      .innerJoin(
        EcommerceProduct,
        and(
          activeRecord(EcommerceProduct),
          eq(EcommerceProduct.id, EcommerceOffer.productId),
        ),
      )
      .where(
        and(
          activeRecord(EcommerceOffer),
          inArray(EcommerceOffer.storeId, storeIds),
          or(
            inArray(EcommerceOffer.variant, storeProductOfferVariants(false)),
            and(
              inArray(EcommerceOffer.storeId, costVisibleStoreIds),
              inArray(EcommerceOffer.variant, storeProductOfferVariants(true)),
            ),
          ),
        ),
      )
      .groupBy(EcommerceOffer.storeId);
  }

  private async visibleStoreEmployees(
    storeIds: string[],
    employeeVariants: string[],
  ) {
    await trackRepositoryRead(StoreGrant, this.db, {
      and: [
        {
          column: "ecommerceModuleStoreId",
          method: "inArray",
          value: storeIds,
        },
      ],
    });
    await trackRepositoryRead(StoreGrant, this.db, {
      and: [{ column: "variant", method: "eq", value: "assistant" }],
    });
    await trackRepositoryRead(Table, this.db);
    await trackRepositoryRead(SubjectProfile, this.db);
    await trackRepositoryRead(Profile, this.db);

    const staff = this.db
      .select({
        storeId: StoreGrant.ecommerceModuleStoreId,
        subjectId: StoreGrant.subjectId,
        agent: sql<boolean>`bool_or(${StoreGrant.variant} = 'crm-agent')`.as(
          "agent",
        ),
      })
      .from(StoreGrant)
      .where(
        and(
          activeRecord(StoreGrant),
          inArray(StoreGrant.ecommerceModuleStoreId, storeIds),
          inArray(StoreGrant.variant, employeeVariants),
        ),
      )
      .groupBy(StoreGrant.ecommerceModuleStoreId, StoreGrant.subjectId)
      .as("staff");

    const assistant = this.db
      .select({ id: StoreGrant.id })
      .from(StoreGrant)
      .where(
        and(
          activeRecord(StoreGrant),
          eq(StoreGrant.subjectId, Table.id),
          eq(StoreGrant.variant, "assistant"),
        ),
      );
    const profile = this.db
      .select({
        title: Profile.title,
        subtitle: Profile.subtitle,
        slug: Profile.slug,
        variant: Profile.variant,
        adminTitle: Profile.adminTitle,
        matches: sql<number>`count(*) over ()`.as("matches"),
      })
      .from(SubjectProfile)
      .innerJoin(
        Profile,
        and(
          activeRecord(Profile),
          eq(Profile.id, SubjectProfile.socialModuleProfileId),
        ),
      )
      .where(
        and(
          activeRecord(SubjectProfile),
          eq(SubjectProfile.subjectId, Table.id),
          eq(SubjectProfile.variant, "default"),
          sql`(${Profile.variant} = 'artificial-intelligence') = ${staff.agent}`,
        ),
      )
      .orderBy(SubjectProfile.createdAt, SubjectProfile.id)
      .limit(1)
      .as("employee_profile");

    const name = sql<string>`coalesce(nullif(${profile.title}->>'ru', ''), nullif(${profile.title}->>'en', ''), nullif(${profile.adminTitle}, ''), ${Table.slug})`;
    return this.db
      .select({
        storeId: staff.storeId,
        id: Table.id,
        agent: staff.agent,
        name: name.as("employee_name"),
        subjectSlug: sql<string>`${Table.slug}`.as("subject_slug"),
        profileTitle: profile.title,
        profileSubtitle: profile.subtitle,
        profileSlug: profile.slug,
        profileVariant: profile.variant,
      })
      .from(staff)
      .innerJoin(Table, and(activeRecord(Table), eq(Table.id, staff.subjectId)))
      .leftJoinLateral(
        profile,
        or(eq(staff.agent, false), eq(profile.matches, 1)),
      )
      .where(
        or(
          and(
            eq(staff.agent, true),
            eq(Table.variant, "agent"),
            notExists(assistant),
          ),
          and(
            eq(staff.agent, false),
            ne(Table.variant, "agent"),
            sql`${name} <> ''`,
          ),
        ),
      )
      .as("visible_staff");
  }

  async storeEmployeeCounts(storeIds: string[], employeeVariants: string[]) {
    const staff = await this.visibleStoreEmployees(storeIds, employeeVariants);
    return this.db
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
      this.db
        .select()
        .from(staff)
        .where(matches)
        .orderBy(staff.id)
        .limit(input.limit)
        .offset(input.offset),
      this.db.select({ total: count() }).from(staff).where(matches),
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
    const table = {
      categories: Category,
      "attribute-keys": AttributeKey,
      attributes: Attribute,
    }[kind];
    const [record] = await this.db
      .select({ updatedAt: table.updatedAt })
      .from(table)
      .where(and(activeRecord(table), eq(table.id, id)))
      .for("update");
    return record?.updatedAt.toISOString();
  }

  private catalogKeyFilter() {
    return and(
      eq(AttributeKey.variant, "default"),
      eq(AttributeKey.type, "feature"),
      inArray(AttributeKey.field, ["string", "number"]),
      notInArray(AttributeKey.slug, reservedCatalogKeySlugs),
      sql`${AttributeKey.slug} !~* ${sensitiveCatalogKeySlugPattern.source}`,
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
      const table = kind === "categories" ? Category : AttributeKey;
      await trackRepositoryRead(table, this.db);
      const visible = and(
        kind === "categories"
          ? eq(Category.variant, "default")
          : this.catalogKeyFilter(),
        ids ? inArray(table.id, ids) : undefined,
        this.catalogSearch(
          search,
          [table.slug, table.adminTitle],
          [table.title],
        ),
      );
      const [items, [row]] = await Promise.all([
        this.db
          .select({
            id: table.id,
            slug: table.slug,
            adminTitle: table.adminTitle,
            title: table.title,
            ...(kind === "attribute-keys" && { field: AttributeKey.field }),
          })
          .from(table)
          .where(and(activeRecord(table), visible))
          .orderBy(table.adminTitle, table.id)
          .limit(limit)
          .offset(offset),
        this.db
          .select({ total: count() })
          .from(table)
          .where(and(activeRecord(table), visible)),
      ]);
      return { items, total: row.total };
    }

    for (const table of [
      Attribute,
      AttributeKey,
      KeyAttribute,
      StoreAttribute,
      ProductAttribute,
      OfferAttribute,
      AttributeCurrency,
      EcommerceOffer,
    ]) {
      await trackRepositoryRead(table, this.db);
    }
    const visibleOffer = and(
      eq(EcommerceOffer.storeId, storeId),
      inArray(
        EcommerceOffer.variant,
        storeProductOfferVariants(input.canReadCosts),
      ),
    );
    const inStore = this.db
      .select({ id: StoreAttribute.id })
      .from(StoreAttribute)
      .where(
        and(
          activeRecord(StoreAttribute),
          eq(StoreAttribute.attributeId, Attribute.id),
          eq(StoreAttribute.storeId, storeId),
        ),
      );
    const inProduct = this.db
      .select({ id: ProductAttribute.id })
      .from(ProductAttribute)
      .innerJoin(
        EcommerceOffer,
        and(
          activeRecord(EcommerceOffer),
          eq(EcommerceOffer.productId, ProductAttribute.productId),
        ),
      )
      .where(
        and(
          activeRecord(ProductAttribute),
          eq(ProductAttribute.attributeId, Attribute.id),
          visibleOffer,
        ),
      );
    const inOffer = this.db
      .select({ id: OfferAttribute.id })
      .from(OfferAttribute)
      .innerJoin(
        EcommerceOffer,
        and(
          activeRecord(EcommerceOffer),
          eq(EcommerceOffer.id, OfferAttribute.storesToProductsId),
        ),
      )
      .where(
        and(
          activeRecord(OfferAttribute),
          eq(OfferAttribute.attributeId, Attribute.id),
          visibleOffer,
        ),
      );
    const keyCount = this.db
      .select({ total: count() })
      .from(KeyAttribute)
      .where(
        and(
          activeRecord(KeyAttribute),
          eq(KeyAttribute.attributeId, Attribute.id),
        ),
      );
    const currency = this.db
      .select({ id: AttributeCurrency.id })
      .from(AttributeCurrency)
      .where(
        and(
          activeRecord(AttributeCurrency),
          eq(AttributeCurrency.attributeId, Attribute.id),
        ),
      );
    const visible = and(
      eq(Attribute.variant, "default"),
      this.catalogKeyFilter(),
      sql`(${keyCount}) = 1`,
      notExists(currency),
      or(exists(inStore), exists(inProduct), exists(inOffer)),
      ids ? inArray(Attribute.id, ids) : undefined,
      this.catalogSearch(
        search,
        [
          Attribute.slug,
          Attribute.adminTitle,
          AttributeKey.slug,
          AttributeKey.adminTitle,
          sql`case when ${AttributeKey.field} = 'number' then ${Attribute.number}::text end`,
        ],
        [
          sql`case when ${AttributeKey.field} = 'string' then ${Attribute.string} end`,
          AttributeKey.title,
        ],
      ),
    );
    const entries = this.db
      .select({
        id: Attribute.id,
        slug: Attribute.slug,
        adminTitle: Attribute.adminTitle,
        number: Attribute.number,
        text: Attribute.string,
        field: AttributeKey.field,
        keyId: sql<string>`${AttributeKey.id}`.as("key_id"),
        keyAdminTitle: sql<string>`${AttributeKey.adminTitle}`.as(
          "key_admin_title",
        ),
        keyTranslations: AttributeKey.title,
      })
      .from(Attribute)
      .innerJoin(
        KeyAttribute,
        and(
          activeRecord(KeyAttribute),
          eq(KeyAttribute.attributeId, Attribute.id),
        ),
      )
      .innerJoin(
        AttributeKey,
        and(
          activeRecord(AttributeKey),
          eq(AttributeKey.id, KeyAttribute.attributeKeyId),
        ),
      )
      .where(and(activeRecord(Attribute), visible))
      .as("directory_attributes");
    const [rows, [row]] = await Promise.all([
      this.db
        .select()
        .from(entries)
        .orderBy(entries.adminTitle, entries.id)
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(entries),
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

  storeCatalogProducts(input: IStoreCatalogPage) {
    return this.storeProductPage(input, (visible) =>
      this.db
        .select()
        .from(EcommerceProduct)
        .where(and(activeRecord(EcommerceProduct), visible))
        .orderBy(EcommerceProduct.id)
        .limit(input.limit)
        .offset(input.offset),
    );
  }

  private async storeProductPage<TItem>(
    input: IStoreCatalogPage,
    readPage: (visible: SQL | undefined) => PromiseLike<TItem[]>,
  ) {
    const { storeId, offerVariants, search } = input;
    await trackRepositoryRead(EcommerceOffer, this.db, {
      and: [{ column: "storeId", method: "eq", value: storeId }],
    });
    await trackRepositoryRead(EcommerceProduct, this.db);

    const belongsToStore = this.db
      .select({ id: EcommerceOffer.id })
      .from(EcommerceOffer)
      .where(
        and(
          activeRecord(EcommerceOffer),
          eq(EcommerceOffer.productId, EcommerceProduct.id),
          eq(EcommerceOffer.storeId, storeId),
          inArray(EcommerceOffer.variant, offerVariants),
        ),
      );
    const matches = search
      ? or(
          sql`strpos(lower(${EcommerceProduct.slug}), lower(${search})) > 0`,
          sql`strpos(lower(${EcommerceProduct.adminTitle}), lower(${search})) > 0`,
          sql`exists (
            select 1 from jsonb_each_text(${EcommerceProduct.title}) as title
            where strpos(lower(title.value), lower(${search})) > 0
          )`,
        )
      : undefined;
    const visible = and(exists(belongsToStore), matches);
    const [items, [row]] = await Promise.all([
      readPage(visible),
      this.db
        .select({ total: count() })
        .from(EcommerceProduct)
        .where(and(activeRecord(EcommerceProduct), visible)),
    ]);
    return { items, total: row.total };
  }
}
