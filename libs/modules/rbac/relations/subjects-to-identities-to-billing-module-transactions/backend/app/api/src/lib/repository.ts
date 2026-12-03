import "reflect-metadata";
import { and, eq } from "drizzle-orm";
import { Table as ConnectionStores } from "@sps/rbac/relations/subjects-to-identities-to-ecommerce-module-stores/backend/repository/database";
import { Table as ProviderConnections } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database";
import { Table as ExecutionLinks } from "@sps/rbac/relations/executions-to-billing-module-transactions/backend/repository/database";
import { injectFromBase, injectable } from "inversify";
import { DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-identities-to-billing-module-transactions/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async bindProviderConnection(
    transactionId: string,
    storeId: string,
    connectionId: string,
    executorId?: string,
  ) {
    const [connection] = await this.db
      .select({ subjectId: ProviderConnections.subjectId })
      .from(ProviderConnections)
      .innerJoin(
        ConnectionStores,
        and(
          eq(ConnectionStores.subjectsToIdentitiesId, ProviderConnections.id),
          eq(ConnectionStores.variant, "scope"),
        ),
      )
      .where(
        and(
          eq(ProviderConnections.id, connectionId),
          eq(ProviderConnections.variant, "provider-connection"),
          eq(ConnectionStores.ecommerceModuleStoreId, storeId),
        ),
      );
    if (!connection || (executorId && executorId !== connection.subjectId)) {
      throw new Error(
        "Conflict error. The provider connection must belong to this Store and executor",
      );
    }
    const [execution] = await this.db
      .select({ connectionId: Execution.providerConnectionId })
      .from(ExecutionLinks)
      .innerJoin(Execution, eq(Execution.id, ExecutionLinks.executionId))
      .where(
        and(
          eq(ExecutionLinks.billingModuleTransactionId, transactionId),
          eq(ExecutionLinks.variant, "reservation"),
        ),
      );
    if (execution) {
      if (execution.connectionId !== connectionId)
        throw new Error(
          "Conflict error. The reservation belongs to a different provider connection",
        );
      return;
    }
    const [stored] = await this.db
      .select({ connectionId: Table.subjectsToIdentitiesId })
      .from(Table)
      .where(
        and(
          eq(Table.billingModuleTransactionId, transactionId),
          eq(Table.variant, "provider-connection"),
        ),
      );
    if (stored) {
      if (stored.connectionId !== connectionId)
        throw new Error(
          "Conflict error. The reservation belongs to a different provider connection",
        );
      return;
    }
    await this.db.insert(Table).values({
      variant: "provider-connection",
      billingModuleTransactionId: transactionId,
      subjectsToIdentitiesId: connectionId,
    });
  }
}
