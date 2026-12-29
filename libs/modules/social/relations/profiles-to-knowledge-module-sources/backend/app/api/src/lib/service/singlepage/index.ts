import { createService as createOfferLinks } from "@sps/social/relations/profiles-to-knowledge-module-sources-to-ecommerce-module-stores-to-products/backend/app/api/src/lib/bootstrap";
import { createService as createOffers } from "@sps/ecommerce/relations/stores-to-products/backend/app/api/src/lib/bootstrap";
import { eq, inArray, sql } from "drizzle-orm";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  CRUDService,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/social/relations/profiles-to-knowledge-module-sources/backend/repository/database";

import type { Repository } from "../../repository";
import { createService as createStores } from "@sps/social/relations/profiles-to-knowledge-module-sources-to-ecommerce-module-stores/backend/app/api/src/lib/bootstrap";
import { createService as createThreads } from "@sps/social/relations/profiles-to-knowledge-module-sources-to-threads/backend/app/api/src/lib/bootstrap";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  declare repository: Repository;

  // Scope is a historical access boundary. A restored source must never
  // become a personal source because one of its owners has been archived.
  private async scopes(ids: string[]) {
    if (!ids.length) return [];
    const stores = createStores(this.appAssembly).scopeHistory("source_stores");
    const assignments = createOfferLinks(this.appAssembly).scopeHistory(
      "source_offers",
    );
    const threads = createThreads(this.appAssembly).scopeHistory(
      "source_projects",
    );
    const sources = this.selectProjection(
      "source_memberships",
      undefined,
      true,
    );
    const offers = createOffers(this.appAssembly).taskHistoryProjection(
      "source_catalog",
    );
    for (const owner of [stores, assignments, threads]) {
      await owner.track({
        and: [
          {
            column: "profilesToKnowledgeModuleSourcesId",
            method: "inArray",
            value: ids,
          },
        ],
      });
    }
    await sources.track({
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    await offers.track();
    const source = sources.records;
    const direct = stores.records;
    const placement = assignments.records;
    const offer = offers.records;
    const project = threads.records;
    const storeIds = this.readQueries
      .select({ id: direct.ecommerceModuleStoreId })
      .from(direct)
      .where(eq(direct.profilesToKnowledgeModuleSourcesId, source.id))
      .union(
        this.readQueries
          .select({ id: offer.storeId })
          .from(placement)
          .innerJoin(offer, eq(offer.id, placement.storesToProductsId))
          .where(eq(placement.profilesToKnowledgeModuleSourcesId, source.id)),
      );
    const offerIds = this.readQueries
      .selectDistinct({ id: placement.storesToProductsId })
      .from(placement)
      .where(eq(placement.profilesToKnowledgeModuleSourcesId, source.id));
    const projectIds = this.readQueries
      .selectDistinct({ id: project.threadId })
      .from(project)
      .where(eq(project.profilesToKnowledgeModuleSourcesId, source.id));
    // Scalar subqueries reject competing owners. Never pick an arbitrary scope.
    return this.readQueries
      .select({
        id: source.id,
        storeId: sql<string | null>`(${storeIds})`,
        offerId: sql<string | null>`(${offerIds})`,
        projectId: sql<string | null>`(${projectIds})`,
      })
      .from(source)
      .where(inArray(source.id, ids));
  }

  private async withScopes(rows: (typeof Table.$inferSelect)[]) {
    const scopes = new Map(
      (await this.scopes(rows.map(({ id }) => id))).map(
        (scope) => [scope.id, scope] as const,
      ),
    );
    return rows.flatMap((row) => {
      const scope = scopes.get(row.id);
      return scope ? [{ ...row, ...scope }] : [];
    });
  }

  async findWithScopes(props?: Parameters<Repository["find"]>[0]) {
    return this.withScopes(await super.find(props));
  }

  async findByIdWithScopes(props: { id: string }) {
    const row = await super.findById(props);
    return row ? ((await this.withScopes([row]))[0] ?? null) : null;
  }

  protected override async insert(data: Record<string, unknown>) {
    this.assertProfileScope(data);
    const { storeId, projectId, offerId, ...fields } = data;
    if (
      (storeId != null && typeof storeId !== "string") ||
      (projectId != null && typeof projectId !== "string")
    ) {
      throw new Error("Validation error. Knowledge scope requires valid IDs");
    }
    if (!storeId && !projectId) return super.insert(fields);
    return withConsistencyTransaction(this.repository.db, async () => {
      const row = await super.insert(fields);
      if (typeof storeId === "string") {
        await createStores(this.appAssembly).create({
          data: {
            profilesToKnowledgeModuleSourcesId: row.id,
            ecommerceModuleStoreId: storeId,
            variant: "scope",
          },
        });
      }
      if (typeof projectId === "string") {
        await createThreads(this.appAssembly).create({
          data: {
            profilesToKnowledgeModuleSourcesId: row.id,
            threadId: projectId,
            variant: "scope",
          },
        });
      }
      return row;
    });
  }

  override async update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect> & {
      storeId?: string | null;
      offerId?: string | null;
      projectId?: string | null;
    };
  }) {
    const fields = [
      "profileId",
      "knowledgeModuleSourceId",
      "variant",
      "storeId",
      "offerId",
      "projectId",
    ] as const;
    if (fields.some((field) => props.data[field] !== undefined)) {
      const [current] = await this.findWithScopes({
        params: {
          filters: { and: [{ column: "id", method: "eq", value: props.id }] },
        },
      });
      if (current) {
        const changesScope = fields.some(
          (field) =>
            props.data[field] !== undefined &&
            props.data[field] !== current[field],
        );
        if (changesScope) {
          if (
            current.storeId ||
            current.offerId ||
            current.projectId ||
            current.variant === "customer-memory"
          ) {
            throw new Error(
              "Validation error. The access scope of an existing knowledge link must be preserved",
            );
          }
          if (
            props.data.storeId ||
            props.data.offerId ||
            props.data.projectId
          ) {
            throw new Error(
              "Validation error. Create the knowledge link in its intended access scope",
            );
          }
          this.assertProfileScope({ ...current, ...props.data });
        }
      }
    }
    const { storeId, offerId, projectId, ...data } = props.data;
    return super.update({ id: props.id, data });
  }

  private assertProfileScope(data: Record<string, unknown>) {
    if (
      data.variant === "product-specification" ||
      data.offerId ||
      (data.variant === "customer-memory"
        ? data.projectId && !data.storeId
        : data.storeId || data.projectId)
    ) {
      throw new Error(
        "Validation error. Link the knowledge source to the profile",
      );
    }
  }
}
