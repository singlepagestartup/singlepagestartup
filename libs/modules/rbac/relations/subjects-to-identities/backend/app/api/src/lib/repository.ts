import "reflect-metadata";
import {
  and,
  eq,
  getOperators,
  gt,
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
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database";
import {
  Table,
  adminRecordColumns,
} from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";
import { providerIdentityRelationVariants } from "@sps/rbac/relations/subjects-to-identities/sdk/model";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override get readScope() {
    return notInArray(Table.variant, [...providerIdentityRelationVariants]);
  }

  async adminRecords(params?: FindServiceProps["params"]) {
    const filters = queryBuilder.filters<typeof Table>({
      table: adminRecordColumns,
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
    await this.trackRead(params?.filters);

    return this.db
      .select(adminRecordColumns)
      .from(Table)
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

  async findProviderAdminRecord(id: string) {
    const [record] = await this.db
      .select(adminRecordColumns)
      .from(Table)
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
          eq(Table.storeId, storeId),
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
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "storeId", method: "eq", value: storeId }],
    });
    const rows = await this.db
      .select()
      .from(Table)
      .where(
        and(
          eq(Table.variant, "provider-connection"),
          eq(Table.storeId, storeId),
          filters.id ? eq(Table.id, filters.id) : undefined,
          filters.ownerId ? eq(Table.ownerId, filters.ownerId) : undefined,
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
    return rows.map((row) => ({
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
    const [row] = await this.db
      .insert(Table)
      .values({ ...data, variant: "provider-connection", active: true })
      .returning({ id: Table.id });
    return { ...data, id: row.id, active: true };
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
          eq(Table.storeId, storeId),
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
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "storeId", method: "eq", value: storeId }],
    });
    const connection = alias(Table, "connection");
    const rows = await this.db
      .select({ assignment: Table, executorId: connection.subjectId })
      .from(Table)
      .innerJoin(
        connection,
        and(
          eq(connection.variant, "provider-connection"),
          eq(connection.identityId, Table.identityId),
          eq(connection.storeId, Table.storeId),
        ),
      )
      .where(
        and(
          eq(Table.storeId, storeId),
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
          eq(Table.storeId, storeId),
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
      storeId: data.storeId,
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
            eq(Table.storeId, data.storeId),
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
