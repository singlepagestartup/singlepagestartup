import { eq } from "drizzle-orm";
import type { IReadProjection } from "@sps/shared-backend-api";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/social/relations/profiles-to-knowledge-module-sources-to-ecommerce-module-stores/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  scopeHistory(alias: string) {
    return this.scopedProjection(
      alias,
      eq(Table.variant, "scope"),
      true,
      null,
      {
        profilesToKnowledgeModuleSourcesId:
          Table.profilesToKnowledgeModuleSourcesId,
        ecommerceModuleStoreId: Table.ecommerceModuleStoreId,
      },
    ) as unknown as IReadProjection<
      Pick<
        typeof Table.$inferSelect,
        "profilesToKnowledgeModuleSourcesId" | "ecommerceModuleStoreId"
      >
    >;
  }
}
