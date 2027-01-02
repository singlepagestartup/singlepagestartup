import "reflect-metadata";
import { and, eq, inArray, notLike, or, type SQL, sql } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  Configuration,
  trackRepositoryRead,
  type IReadProjection,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";
import { providerIdentityRelationVariants } from "@sps/rbac/relations/subjects-to-identities/sdk/model";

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

  providerReceiptProjection(alias: string) {
    return this.scopedProjection(
      alias,
      inArray(Table.variant, providerIdentityRelationVariants),
      false,
      null,
      {
        id: Table.id,
        subjectId: Table.subjectId,
        identityId: Table.identityId,
      },
    ) as unknown as IReadProjection<
      Pick<typeof Table.$inferSelect, "id" | "subjectId" | "identityId">
    >;
  }

  providerConnectionProjection(alias: string) {
    return this.scopedProjection(
      alias,
      eq(Table.variant, "provider-connection"),
      false,
      null,
      {
        id: Table.id,
        subjectId: Table.subjectId,
        identityId: Table.identityId,
        label: Table.label,
        externalAccount: Table.externalAccount,
        version: Table.version,
        active: Table.active,
        terms: Table.terms,
      },
    ) as unknown as IReadProjection<
      Pick<
        typeof Table.$inferSelect,
        | "id"
        | "subjectId"
        | "identityId"
        | "label"
        | "externalAccount"
        | "version"
        | "active"
        | "terms"
      >
    >;
  }

  withProviderSubjectLock<T>(subjectId: string, operation: () => Promise<T>) {
    return this.inTransaction(async () => {
      await this.db.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${`rbac:provider-subject:${subjectId}`}))`,
      );
      return operation();
    });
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

  async createProviderConnection(
    data: {
      identityId: string;
      subjectId: string;
      label: string;
      externalAccount: string;
      version: string;
      models?: IProviderModel[];
    },
    currentId?: string,
  ) {
    const { models = [], ...connection } = data;
    if (currentId) {
      await this.db
        .update(Table)
        .set({
          variant: "provider-connection-history",
          updatedAt: new Date(),
        })
        .where(and(activeRecord(Table), eq(Table.id, currentId)));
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
  }

  async updateProviderConnection(
    subjectId: string,
    id: string,
    data: {
      active: boolean;
      version?: string;
      label?: string;
      externalAccount?: string;
      models?: IProviderModel[];
    },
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
    return updated;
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

  protected override get readScope() {
    if (this.visibility) {
      return or(notLike(this.Table.variant, "provider-%"), this.visibility);
    }
    return undefined;
  }
}
