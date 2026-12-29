/**
 * BDD Suite: profile knowledge scoped to an offer and a conversation.
 * Given an employee's source attached to a store offer and a thread
 * When the offer and the scope relations are archived
 * Then the source retains its original scope on both detail and list reads.
 */
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as Source } from "@sps/knowledge/models/source/backend/repository/database";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database";
import { Table as Product } from "@sps/ecommerce/models/product/backend/repository/database";
import { Table as Offer } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";
import { Table as Thread } from "@sps/social/models/thread/backend/repository/database";
import { Table as Profile } from "@sps/social/models/profile/backend/repository/database";
import { Table as Membership } from "@sps/social/relations/profiles-to-knowledge-module-sources/backend/repository/database";
import { Table as OfferScope } from "@sps/social/relations/profiles-to-knowledge-module-sources-to-ecommerce-module-stores-to-products/backend/repository/database";
import { Table as ThreadScope } from "@sps/social/relations/profiles-to-knowledge-module-sources-to-threads/backend/repository/database";
import { createService } from "../../bootstrap";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
});

it("retains historical knowledge scope without transferring it to a personal source", async () => {
  const links = createService(createAppAssembly());
  const rollback = new Error("Discard knowledge fixture");
  await expect(
    getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const [storeId, productId, offerId, profileId, threadId] = Array.from(
          { length: 5 },
          () => randomUUID(),
        );
        await tx.insert(Store).values({ id: storeId, slug: storeId });
        await tx.insert(Product).values({
          id: productId,
          slug: productId,
          kind: "digital",
          type: "one_off",
        });
        await tx
          .insert(Offer)
          .values({ id: offerId, sku: offerId, storeId, productId });
        await tx.insert(Profile).values({ id: profileId });
        await tx.insert(Thread).values({ id: threadId });
        const [work, personal] = await tx
          .insert(Source)
          .values(
            ["Work", "Personal"].map((title) => ({
              title,
              slug: randomUUID(),
            })),
          )
          .returning();
        const [scoped, plain] = await tx
          .insert(Membership)
          .values(
            [work, personal].map((source) => ({
              profileId,
              knowledgeModuleSourceId: source.id,
            })),
          )
          .returning();
        const owner = { profilesToKnowledgeModuleSourcesId: scoped.id };
        await tx
          .insert(OfferScope)
          .values({ ...owner, storesToProductsId: offerId });
        await tx.insert(ThreadScope).values({ ...owner, threadId });
        const boundary = {
          id: scoped.id,
          storeId,
          offerId,
          projectId: threadId,
        };
        await expect(
          links.findByIdWithScopes({ id: scoped.id }),
        ).resolves.toMatchObject(boundary);
        const archived = { deletedAt: new Date() };
        await tx.update(Offer).set(archived).where(eq(Offer.id, offerId));
        await tx
          .update(OfferScope)
          .set(archived)
          .where(eq(OfferScope.profilesToKnowledgeModuleSourcesId, scoped.id));
        await tx
          .update(ThreadScope)
          .set(archived)
          .where(eq(ThreadScope.profilesToKnowledgeModuleSourcesId, scoped.id));
        await expect(
          links.findByIdWithScopes({ id: scoped.id }),
        ).resolves.toMatchObject(boundary);
        const records = await links.findWithScopes({
          params: {
            filters: {
              and: [{ column: "profileId", method: "eq", value: profileId }],
            },
          },
        });
        expect(records).toHaveLength(2);
        expect(records).toEqual(
          expect.arrayContaining([
            expect.objectContaining(boundary),
            expect.objectContaining({
              id: plain.id,
              storeId: null,
              offerId: null,
              projectId: null,
            }),
          ]),
        );
        throw rollback;
      }),
    ),
  ).rejects.toBe(rollback);
});
