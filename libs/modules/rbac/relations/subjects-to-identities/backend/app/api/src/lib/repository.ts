import "reflect-metadata";
import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  notLike,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  Configuration,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table as Identity } from "@sps/rbac/models/identity/backend/repository/database";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database";
import { Table } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";
import { providerIdentityRelationVariants } from "@sps/rbac/relations/subjects-to-identities/sdk/model";

interface IProviderModel {
  capability: string;
  model: string;
  terms: unknown;
}

async function hasConnectionExecution(db: Repository["db"], id: string) {
  await trackRepositoryRead(
    Execution,
    db,
    { and: [{ column: "providerConnectionId", method: "eq", value: id }] },
    { endpoints: false },
  );
  const [execution] = await db
    .select({ id: Execution.id })
    .from(Execution)
    .where(eq(Execution.providerConnectionId, id))
    .limit(1);
  return Boolean(execution);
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
      .innerJoin(
        Identity,
        and(activeRecord(Identity), eq(Table.identityId, Identity.id)),
      )
      .where(
        and(
          activeRecord(Table),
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

  withProviderSubjectLock<T>(subjectId: string, operation: () => Promise<T>) {
    return this.inTransaction(async () => {
      await this.db.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${`rbac:provider-subject:${subjectId}`}))`,
      );
      return operation();
    });
  }

  async providerConnection(subjectId: string) {
    // The relation's endpoint dependencies include both Identity and Subject.
    await trackRepositoryRead(Table, this.db, {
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
      .innerJoin(
        Identity,
        and(activeRecord(Identity), eq(Identity.id, Table.identityId)),
      )
      .where(
        and(
          activeRecord(Table),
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
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [row] = await this.db
      .select({
        id: Table.id,
        subjectId: Table.subjectId,
        identityId: Table.identityId,
      })
      .from(Table)
      .where(
        and(
          activeRecord(Table),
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
          .where(and(activeRecord(Table), eq(Table.id, current.id)));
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
          activeRecord(Table),
          eq(Table.id, id),
          eq(Table.subjectId, subjectId),
          eq(Table.variant, "provider-connection"),
        ),
      )
      .returning({ id: Table.id });
    return updated ? this.providerConnection(subjectId) : undefined;
  }

  async lockProviderConnection(id: string) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [row] = await this.db
      .select({ id: Table.id, variant: Table.variant })
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          eq(Table.id, id),
          inArray(Table.variant, providerIdentityRelationVariants),
        ),
      )
      .for("update");
    return row;
  }

  hasConnectionExecution(id: string) {
    return hasConnectionExecution(this.db, id);
  }
}

/** The standard record API uses the effective configuration and database for its request. */
export class RecordsRepository extends DatabaseRepository<typeof Table> {
  constructor(
    owner: Repository,
    private readonly visibility?: SQL,
  ) {
    super(
      new Configuration({ repository: owner.configuration.repository }),
      owner.appAssembly,
    );
    this.db = owner.db;
  }

  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (!record.variant.startsWith("provider-")) {
      return;
    }
    if (action === "restore") {
      throw new Error(
        "Conflict error. Reconnect this provider through the Subject provider connection",
      );
    }
    const history = await hasConnectionExecution(this.db, record.id);
    if (history || record.variant === "provider-connection-history") {
      throw new Error(
        "Conflict error. The provider connection is retained for its history",
      );
    }
  }

  protected override get readScope() {
    if (this.visibility) {
      return or(notLike(this.Table.variant, "provider-%"), this.visibility);
    }
    return undefined;
  }
}
