import "reflect-metadata";
import {
  and,
  asc,
  eq,
  getOperators,
  inArray,
  isNotNull,
  notLike,
  sql,
} from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  type FindServiceProps,
  queryBuilder,
  recordReadScope,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table as Identity } from "@sps/rbac/models/identity/backend/repository/database";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database";
import {
  Table,
  adminRecordColumns,
} from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";
import {
  route,
  providerIdentityRelationVariants,
} from "@sps/rbac/relations/subjects-to-identities/sdk/model";

interface IProviderModel {
  capability: string;
  model: string;
  terms: unknown;
}

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override get readScope() {
    return notLike(Table.variant, "provider-%");
  }

  async notificationEmail(subjectId: string) {
    await Promise.all([
      this.trackRead({
        and: [{ column: "subjectId", method: "eq", value: subjectId }],
      }),
      trackRepositoryRead(Identity, this.db),
    ]);
    const [identity] = await this.db
      .select({ email: Identity.email })
      .from(Table)
      .innerJoin(Identity, eq(Table.identityId, Identity.id))
      .where(
        and(
          eq(Table.subjectId, subjectId),
          eq(Table.variant, "default"),
          eq(Identity.usage, "inbound"),
          eq(Identity.variant, "default"),
          inArray(Identity.provider, ["email_and_password", "oauth_google"]),
          isNotNull(Identity.email),
        ),
      )
      .orderBy(asc(Table.orderIndex), asc(Table.createdAt), asc(Table.id))
      .limit(1);
    return identity?.email ?? undefined;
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
    const visibility = await recordReadScope(route, Table.id);
    return this.db
      .select(adminRecordColumns)
      .from(Table)
      .where(and(visibility, ...(filters ?? [])))
      .limit(Number(params?.limit))
      .offset(Number(params?.offset))
      .orderBy(...order);
  }

  withProviderSubjectLock<T>(subjectId: string, operation: () => Promise<T>) {
    return this.inTransaction(async () => {
      await this.db.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${`rbac:provider-subject:${subjectId}`}))`,
      );
      return operation();
    });
  }

  async providerConnection(subjectId: string) {
    await this.trackRead({
      and: [{ column: "subjectId", method: "eq", value: subjectId }],
    });
    const [row] = await this.db
      .select({
        id: Table.id,
        subjectId: Table.subjectId,
        identityId: Table.identityId,
        label: Table.label,
        externalAccount: Table.externalAccount,
        version: Table.version,
        active: Table.active,
        models: Table.terms,
      })
      .from(Table)
      .innerJoin(Identity, eq(Identity.id, Table.identityId))
      .where(
        and(
          eq(Table.subjectId, subjectId),
          eq(Table.variant, "provider-connection"),
          eq(Identity.usage, "outbound_api"),
        ),
      );
    if (!row) return undefined;
    // The connection-fields constraint requires these fields for current connections.
    return {
      ...row,
      label: row.label!,
      externalAccount: row.externalAccount!,
      version: row.version!,
      active: row.active!,
      models: row.models ?? [],
    };
  }

  async historicalProviderConnection(id: string) {
    const [row] = await this.db
      .select({
        id: Table.id,
        subjectId: Table.subjectId,
        identityId: Table.identityId,
      })
      .from(Table)
      .where(
        and(
          eq(Table.id, id),
          inArray(Table.variant, providerIdentityRelationVariants),
        ),
      );
    return row;
  }

  async createProviderConnection(data: {
    identityId: string;
    subjectId: string;
    label: string;
    externalAccount: string;
    version: string;
    models?: IProviderModel[];
  }) {
    const { models = [], ...connection } = data;
    return this.withProviderSubjectLock(data.subjectId, async () => {
      const current = await this.providerConnection(data.subjectId);
      if (current?.active) {
        throw new Error(
          "Conflict error. Subject already has an active provider connection",
        );
      }
      if (current) {
        await this.db
          .update(Table)
          .set({
            variant: "provider-connection-history",
            updatedAt: new Date(),
          })
          .where(eq(Table.id, current.id));
      }
      const [row] = await this.db
        .insert(Table)
        .values({
          ...connection,
          variant: "provider-connection",
          active: true,
          terms: models,
        })
        .returning({ id: Table.id });
      return { ...connection, models, id: row.id, active: true };
    });
  }

  async updateProviderConnection(
    subjectId: string,
    id: string,
    data: { active: boolean; version?: string; models?: IProviderModel[] },
  ) {
    const { models, ...connection } = data;
    const [updated] = await this.db
      .update(Table)
      .set({ ...connection, terms: models, updatedAt: new Date() })
      .where(
        and(
          eq(Table.id, id),
          eq(Table.subjectId, subjectId),
          eq(Table.variant, "provider-connection"),
        ),
      )
      .returning({ id: Table.id });
    return updated ? this.providerConnection(subjectId) : undefined;
  }

  async deleteAdminRecord(id: string) {
    const record = await this.historicalProviderConnection(id);
    if (!record) throw new Error("Not found. Provider identity relation");
    return this.withProviderSubjectLock(record.subjectId, async () => {
      const [row] = await this.db
        .select(adminRecordColumns)
        .from(Table)
        .where(
          and(
            eq(Table.id, id),
            inArray(Table.variant, providerIdentityRelationVariants),
          ),
        )
        .for("update");
      if (!row) throw new Error("Not found. Provider identity relation");
      const [execution] = await this.db
        .select({ id: Execution.id })
        .from(Execution)
        .where(eq(Execution.providerConnectionId, id))
        .limit(1);
      if (row.variant === "provider-connection-history" || execution) {
        throw new Error(
          "Conflict error. The provider connection is retained for its history",
        );
      }
      await this.db.delete(Table).where(eq(Table.id, id));
      return row;
    });
  }
}
