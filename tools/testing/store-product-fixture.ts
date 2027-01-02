import { route as ecommerceModuleAttributeRoute } from "@sps/ecommerce/models/attribute/sdk/model";
import { route as ecommerceModuleStoresToProductsToAttributesRoute } from "@sps/ecommerce/relations/stores-to-products-to-attributes/sdk/model";
import { route as ecommerceModuleStoreRoute } from "@sps/ecommerce/models/store/sdk/model";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { Table as Product } from "@sps/ecommerce/models/product/backend/repository/database";
import { Table as Offer } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";
import { Table as OfferAttribute } from "@sps/ecommerce/relations/stores-to-products-to-attributes/backend/repository/database";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import {
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { purgeFixtureRecord } from "./browser-cleanup";

export async function createProductStore(subjectId: string) {
  if (!["localhost", "127.0.0.1"].includes(process.env.DATABASE_HOST ?? "")) {
    throw new Error("Store fixtures require the local development database");
  }
  const db = getDrizzle({});
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const ecommerce = subject.modules.ecommerce;
  const slug = "bdd-prices-" + randomUUID();
  const title = "Кружка " + slug;
  const store = await withConsistencyTransaction(db, async () => {
    const row = await ecommerce.store.create({
      data: { slug, title: { ru: "Магазин " + slug } },
    });
    await subject.recordAccess.createPublicReadPermission(
      ecommerceModuleStoreRoute,
      row.id,
    );
    await subject.module.subjectsToEcommerceModuleStores.create({
      data: { subjectId, ecommerceModuleStoreId: row.id, variant: "owner" },
    });
    return row;
  });
  const attributeKey = "volume-" + slug;
  return {
    id: store.id,
    attributeKey,
    slug,
    title,
    async restrictAttributeRead(linkId: string, readerId: string) {
      await withConsistencyTransaction(db, async () => {
        const link = await ecommerce.storesToProductsToAttributes.findById({
          id: linkId,
        });
        if (!link) throw new Error("Missing test attribute link");
        const offer = await ecommerce.storesToProducts.findById({
          id: link.storesToProductsId,
        });
        if (offer?.storeId !== store.id)
          throw new Error("Unexpected test offer");
        const access = subject.protectedContent;
        const roleId = await access.personalRoleId(readerId);
        await access.issueRecordPermissions(
          [
            ecommerceModuleStoresToProductsToAttributesRoute + "/" + link.id,
            ecommerceModuleAttributeRoute + "/" + link.attributeId,
          ],
          [roleId],
        );
      });
    },
    async cleanup() {
      // Include archived price links left by a currency replacement.
      const rows = await db
        .select({
          productId: Product.id,
          attributeId: OfferAttribute.attributeId,
        })
        .from(Offer)
        .innerJoin(Product, eq(Offer.productId, Product.id))
        .leftJoin(
          OfferAttribute,
          eq(OfferAttribute.storesToProductsId, Offer.id),
        )
        .where(and(eq(Offer.storeId, store.id), eq(Product.adminTitle, title)));
      await withConsistencyTransaction(db, async () => {
        for (const id of new Set(rows.map((row) => row.attributeId))) {
          if (id) await purgeFixtureRecord(ecommerce.attribute, id);
        }
        const keys = await ecommerce.attributeKey.find({
          params: {
            filters: {
              and: [{ column: "slug", method: "eq", value: attributeKey }],
            },
          },
        });
        for (const key of keys)
          await purgeFixtureRecord(ecommerce.attributeKey, key.id);
        for (const id of new Set(rows.map((row) => row.productId))) {
          await purgeFixtureRecord(ecommerce.product, id);
        }
        await purgeFixtureRecord(ecommerce.store, store.id);
      });
    },
  };
}
