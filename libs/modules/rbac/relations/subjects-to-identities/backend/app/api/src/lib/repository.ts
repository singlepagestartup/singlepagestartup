import "reflect-metadata";
import {
  and,
  eq,
  getOperators,
  gt,
  getTableColumns,
  inArray,
  notInArray,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  consistencyContext,
  type FindServiceProps,
  queryBuilder,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table as StoreScopes } from "@sps/rbac/relations/subjects-to-identities-to-ecommerce-module-stores/backend/repository/database";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database";
import {
  Table,
  adminRecordColumns,
} from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";
import { providerIdentityRelationVariants } from "@sps/rbac/relations/subjects-to-identities/sdk/model";

const Connection = alias(Table, "provider_connection");
const Owner = alias(Table, "provider_owner");

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override get readScope() {
    return notInArray(Table.variant, [...providerIdentityRelationVariants]);
  }

  private scopedConnections() {
    return this.db
      .select({
        id: Connection.id,
        identityId: Connection.identityId,
        storeId: StoreScopes.ecommerceModuleStoreId,
        ownerId: Owner.subjectId,
        executorId: sql<string>`${Connection.subjectId}`.as(
          "provider_executor_id",
        ),
      })
      .from(Connection)
      .innerJoin(
        StoreScopes,
        and(
          eq(StoreScopes.subjectsToIdentitiesId, Connection.id),
          eq(StoreScopes.variant, "scope"),
        ),
      )
      .leftJoin(
        Owner,
        and(
          eq(Owner.identityId, Connection.identityId),
          eq(Owner.variant, "provider-owner"),
        ),
      )
      .where(eq(Connection.variant, "provider-connection"))
      .as("provider_scope");
  }

  private identitiesForStore(storeId: string) {
    const scope = this.scopedConnections();
    return this.db
      .select({ identityId: scope.identityId })
      .from(scope)
      .where(eq(scope.storeId, storeId));
  }

  private async trackScopes(storeId?: string) {
    await trackRepositoryRead(Table, this.db);
    await trackRepositoryRead(
      StoreScopes,
      this.db,
      storeId
        ? {
            and: [
              {
                column: "ecommerceModuleStoreId",
                method: "eq",
                value: storeId,
              },
            ],
          }
        : undefined,
    );
  }

  async adminRecords(params?: FindServiceProps["params"]) {
    const scope = this.scopedConnections();
    const columns = {
      ...adminRecordColumns,
      storeId: scope.storeId,
      ownerId: scope.ownerId,
    };
    const filters = queryBuilder.filters<typeof Table>({
      table: columns,
      queryFunctions: getOperators(),
      filters: params?.filters,
    });
    const orderBy = params?.orderBy;
    if (Array.isArray(orderBy?.and)) {
      for (const item of orderBy.and) {
        if (item?.column && !Object.hasOwn(adminRecordColumns, item.column)) {
          throw new Error(`Validation error. Unknown column '${item.column}'`);
        }
      }
    }

    const order = this.prepareOrderBy(
      orderBy?.and ? orderBy : { and: [{ column: "id", method: "asc" }] },
    );
    await this.trackScopes();

    return this.db
      .select(columns)
      .from(Table)
      .leftJoin(scope, eq(Table.identityId, scope.identityId))
      .where(and(...(filters ?? [])))
      .limit(Number(params?.limit))
      .offset(Number(params?.offset))
      .orderBy(...order)
      .execute();
  }

  async deleteAdminRecord(id: string) {
    const [record] = await this.db
      .delete(Table)
      .where(
        and(
          eq(Table.id, id),
          inArray(Table.variant, providerIdentityRelationVariants),
        ),
      )
      .returning(adminRecordColumns);
    return record;
  }

  async removeConnectionOwner(identityId: string) {
    await this.db
      .delete(Table)
      .where(
        and(
          eq(Table.identityId, identityId),
          eq(Table.variant, "provider-owner"),
        ),
      );
  }

  async findProviderAdminRecord(id: string) {
    const scope = this.scopedConnections();
    const [record] = await this.db
      .select({
        ...adminRecordColumns,
        storeId: scope.storeId,
        ownerId: scope.ownerId,
      })
      .from(Table)
      .leftJoin(scope, eq(Table.identityId, scope.identityId))
      .where(
        and(
          eq(Table.id, id),
          inArray(Table.variant, providerIdentityRelationVariants),
        ),
      );
    return record;
  }

  async hasProviderAssignments(storeId: string, identityId: string) {
    const [assignment] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          inArray(Table.identityId, this.identitiesForStore(storeId)),
          eq(Table.identityId, identityId),
          inArray(Table.variant, ["provider-default", "provider-assignment"]),
        ),
      )
      .limit(1);
    return Boolean(assignment);
  }

  async hasPendingProviderExecutions(connectionId: string) {
    const [execution] = await this.db
      .select({ id: Execution.id })
      .from(Execution)
      .where(
        and(
          eq(Execution.providerConnectionId, connectionId),
          eq(Execution.providerMode, "identity"),
          gt(Execution.maximum, "0"),
          inArray(Execution.state, [
            "reserved",
            "dispatching",
            "unknown",
            "received",
          ]),
        ),
      )
      .limit(1);
    return Boolean(execution);
  }

  withProviderStoreLock<T>(storeId: string, operation: () => Promise<T>) {
    const run = async () => {
      await this.db.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${`rbac.wallet:provider-store:${storeId}`}))`,
      );
      return operation();
    };
    if (consistencyContext.getStore()?.database) {
      return run();
    }
    return withConsistencyTransaction(this.db, run);
  }

  async providerConnections(
    storeId: string,
    filters: {
      id?: string;
      ownerId?: string;
      subjectId?: string;
      identityId?: string;
      active?: boolean;
    } = {},
  ) {
    await this.trackScopes(storeId);
    const scope = this.scopedConnections();
    const rows = await this.db
      .select({ ...getTableColumns(Table), ownerId: scope.ownerId })
      .from(Table)
      .innerJoin(scope, eq(scope.id, Table.id))
      .where(
        and(
          eq(Table.variant, "provider-connection"),
          eq(scope.storeId, storeId),
          filters.id ? eq(Table.id, filters.id) : undefined,
          filters.ownerId ? eq(scope.ownerId, filters.ownerId) : undefined,
          filters.subjectId
            ? eq(Table.subjectId, filters.subjectId)
            : undefined,
          filters.identityId
            ? eq(Table.identityId, filters.identityId)
            : undefined,
          filters.active !== undefined
            ? eq(Table.active, filters.active)
            : undefined,
        ),
      );
    return rows
      .filter((row) => row.ownerId !== null)
      .map((row) => ({
        id: row.id,
        identityId: row.identityId,
        subjectId: row.subjectId,
        storeId,
        ownerId: row.ownerId!,
        label: row.label!,
        externalAccount: row.externalAccount!,
        version: row.version!,
        active: row.active!,
      }));
  }

  async createProviderConnection(data: {
    identityId: string;
    subjectId: string;
    storeId: string;
    ownerId: string;
    label: string;
    externalAccount: string;
    version: string;
  }) {
    const { ownerId, storeId, ...connection } = data;
    return this.withProviderStoreLock(storeId, async () => {
      const [row] = await this.db
        .insert(Table)
        .values({ ...connection, variant: "provider-connection", active: true })
        .returning({ id: Table.id });
      await this.db
        .insert(Table)
        .values({
          variant: "provider-owner",
          subjectId: ownerId,
          identityId: connection.identityId,
        });
      await this.db
        .insert(StoreScopes)
        .values({
          variant: "scope",
          subjectsToIdentitiesId: row.id,
          ecommerceModuleStoreId: storeId,
        });
      return { ...data, id: row.id, active: true };
    });
  }

  async updateProviderConnection(
    storeId: string,
    id: string,
    data: { active: boolean; version?: string },
  ) {
    await this.db
      .update(Table)
      .set({ ...data, updatedAt: new Date() })
      .where(
        and(
          eq(Table.id, id),
          inArray(Table.identityId, this.identitiesForStore(storeId)),
          eq(Table.variant, "provider-connection"),
        ),
      );
    const [row] = await this.providerConnections(storeId, { id });
    return row;
  }

  async providerAssignments(
    storeId: string,
    filters?: { subjectId: string | null; capability?: string },
  ) {
    await this.trackScopes(storeId);
    const scope = this.scopedConnections();
    const rows = await this.db
      .select({ assignment: Table, executorId: scope.executorId })
      .from(Table)
      .innerJoin(scope, eq(scope.identityId, Table.identityId))
      .where(
        and(
          eq(scope.storeId, storeId),
          sql`${Table.variant} IN ('provider-default','provider-assignment')`,
          filters
            ? eq(
                Table.variant,
                filters.subjectId ? "provider-assignment" : "provider-default",
              )
            : undefined,
          filters?.subjectId
            ? eq(Table.subjectId, filters.subjectId)
            : undefined,
          filters?.capability
            ? eq(Table.capability, filters.capability)
            : undefined,
        ),
      );
    return rows.map(({ assignment, executorId }) => ({
      id: assignment.id,
      storeId,
      executorId,
      identityId: assignment.identityId,
      subjectId:
        assignment.variant === "provider-default" ? null : assignment.subjectId,
      capability: assignment.capability!,
      model: assignment.model!,
      terms: assignment.terms,
    }));
  }

  async removeProviderAssignment(
    storeId: string,
    id: string,
    identityId: string,
  ) {
    const [row] = await this.db
      .delete(Table)
      .where(
        and(
          eq(Table.id, id),
          inArray(Table.identityId, this.identitiesForStore(storeId)),
          eq(Table.identityId, identityId),
          sql`${Table.variant} IN ('provider-default','provider-assignment')`,
        ),
      )
      .returning({ id: Table.id });
    return row;
  }

  async setProviderAssignment(
    data: {
      storeId: string;
      subjectId: string | null;
      executorId: string;
      identityId: string;
      capability: string;
      model: string;
      terms: unknown;
    },
    expected?: { id: string; identityId: string },
  ) {
    const existing =
      expected ?? (await this.providerAssignments(data.storeId, data))[0];
    const values = {
      subjectId: data.subjectId ?? data.executorId,
      identityId: data.identityId,
      variant: data.subjectId ? "provider-assignment" : "provider-default",
      capability: data.capability,
      model: data.model,
      terms: data.terms,
      updatedAt: new Date(),
    };
    if (existing) {
      const [row] = await this.db
        .update(Table)
        .set(values)
        .where(
          and(
            eq(Table.id, existing.id),
            inArray(Table.identityId, this.identitiesForStore(data.storeId)),
            eq(Table.variant, values.variant),
            expected ? eq(Table.identityId, expected.identityId) : undefined,
            expected ? eq(Table.subjectId, values.subjectId) : undefined,
            expected ? eq(Table.capability, values.capability) : undefined,
          ),
        )
        .returning({ id: Table.id });
      return row ? { ...data, id: row.id } : undefined;
    }
    const [row] = await this.db
      .insert(Table)
      .values(values)
      .returning({ id: Table.id });
    return { ...data, id: row.id };
  }
}
