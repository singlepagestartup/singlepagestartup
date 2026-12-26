import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/social/relations/profiles-to-knowledge-module-sources/backend/repository/database";

import { sql, inArray } from "drizzle-orm";
import { Table as Stores } from "@sps/social/relations/profiles-to-knowledge-module-sources-to-ecommerce-module-stores/backend/repository/database";
import { Table as Offers } from "@sps/social/relations/profiles-to-knowledge-module-sources-to-ecommerce-module-stores-to-products/backend/repository/database";
import { Table as Threads } from "@sps/social/relations/profiles-to-knowledge-module-sources-to-threads/backend/repository/database";
import { Table as Offer } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";

type ISourceScope = {
  id: string;
  storeId: string | null;
  offerId: string | null;
  projectId: string | null;
};

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async scopes(ids: string[]): Promise<ISourceScope[]> {
    if (!ids.length) return [];
    for (const resource of [Stores, Offers, Threads]) {
      await trackRepositoryRead(resource, this.db, {
        and: [
          {
            column: "profilesToKnowledgeModuleSourcesId",
            method: "inArray",
            value: ids,
          },
        ],
      });
    }
    await this.trackRead({
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    await trackRepositoryRead(Offer, this.db);
    return this.db.execute<ISourceScope>(sql`
      select ${Table.id} as id,
      (select distinct store_id from (
        select ${Stores.ecommerceModuleStoreId} as store_id from ${Stores}
          where ${Stores.profilesToKnowledgeModuleSourcesId} = ${Table.id} and ${Stores.variant} = 'scope'
        union all
        select ${Offer.storeId} as store_id from ${Offers} join ${Offer} on ${Offer.id} = ${Offers.storesToProductsId}
          where ${Offers.profilesToKnowledgeModuleSourcesId} = ${Table.id} and ${Offers.variant} = 'scope'
      ) scoped_stores) as "storeId",
      (select distinct ${Offers.storesToProductsId} from ${Offers}
        where ${Offers.profilesToKnowledgeModuleSourcesId} = ${Table.id} and ${Offers.variant} = 'scope') as "offerId",
      (select distinct ${Threads.threadId} from ${Threads}
        where ${Threads.profilesToKnowledgeModuleSourcesId} = ${Table.id} and ${Threads.variant} = 'scope') as "projectId"
      from ${Table} where ${inArray(Table.id, ids)}`);
  }
}
