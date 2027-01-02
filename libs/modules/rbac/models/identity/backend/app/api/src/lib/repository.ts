import "reflect-metadata";
import { and, eq, getTableColumns, inArray, sql } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  type IReadProjection,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/identity/backend/repository/database";
import type { IModel } from "@sps/rbac/models/identity/sdk/model";

interface IEmailEvidenceQuery {
  providers: readonly string[];
  limit: number;
  id?: string;
  email?: string;
}

interface ICredentialQuery {
  provider: string;
  field: "email" | "id" | "code";
  value: string;
}

type TCredential = IModel &
  Pick<typeof Table.$inferSelect, "password" | "salt" | "code">;

type TEmailEvidenceUpdate = Pick<
  Partial<typeof Table.$inferInsert>,
  "email" | "emailVerifiedAt" | "code" | "updatedAt"
>;

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async clearCode(id: string) {
    await this.db.update(Table).set({ code: null }).where(eq(Table.id, id));
  }

  protected override get readScope() {
    return eq(this.Table.usage, "inbound");
  }

  outboundProviderProjection(alias: string) {
    return this.scopedProjection(
      alias,
      eq(this.Table.usage, "outbound_api"),
      false,
      null,
      { id: this.Table.id },
    ) as unknown as IReadProjection<{ id: string }>;
  }

  private get publicColumns() {
    const columns = getTableColumns(this.Table);
    return Object.fromEntries(
      Object.keys(this.selectSchema.shape).map((field) => [
        field,
        columns[field as keyof typeof columns],
      ]),
    );
  }

  async findEmailEvidence(props: IEmailEvidenceQuery) {
    const { id, email, limit, providers } = props;
    const table = this.Table;
    // Track the collection for lowercase lookups, including legacy mixed-case rows.
    await trackRepositoryRead(
      table,
      this.db,
      id === undefined
        ? undefined
        : { and: [{ column: "id", method: "eq", value: id }] },
    );
    return this.db
      .select({
        id: table.id,
        provider: table.provider,
        email: table.email,
        account: table.account,
        emailVerifiedAt: table.emailVerifiedAt,
      })
      .from(table)
      .where(
        and(
          activeRecord(table),
          this.readScope,
          inArray(table.provider, providers),
          id === undefined ? undefined : eq(table.id, id),
          email === undefined
            ? undefined
            : sql`lower(${table.email}) = ${email}`,
        ),
      )
      .limit(limit);
  }

  async lockInboundBinding(props: { id: string; email?: string | null }) {
    const table = this.Table;
    await trackRepositoryRead(table, this.db, {
      and: [{ column: "id", method: "eq", value: props.id }],
    });
    const [identity] = await this.db
      .select({
        provider: table.provider,
        account: table.account,
        emailVerifiedAt: table.emailVerifiedAt,
        emailMatches: sql<boolean>`lower(${table.email}) is not distinct from lower(${props.email ?? null}::text)`,
        hasPassword: sql<boolean>`coalesce(${table.password} <> '', false)`,
        hasSalt: sql<boolean>`coalesce(${table.salt} <> '', false)`,
      })
      .from(table)
      .where(and(activeRecord(table), this.writeScope, eq(table.id, props.id)))
      .for("update");
    return identity;
  }

  async insertIdentityWithEmailEvidence(data: typeof Table.$inferInsert) {
    const [identity] = await this.db
      .insert(this.Table)
      .values(data)
      .returning(this.publicColumns);
    return this.selectSchema.parse(identity) as IModel;
  }

  async updateEmailEvidence(id: string, data: TEmailEvidenceUpdate) {
    const [identity] = await this.db
      .update(this.Table)
      .set(data)
      .where(
        and(activeRecord(this.Table), this.writeScope, eq(this.Table.id, id)),
      )
      .returning(this.publicColumns);
    return identity ? (this.selectSchema.parse(identity) as IModel) : null;
  }

  async findOutboundProvider(id: string, includeKeyMask = false) {
    const table = this.Table;
    await trackRepositoryRead(table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [identity] = await this.db
      .select({
        provider: table.provider,
        // A settings read never selects the credential itself. Keep short keys fully hidden.
        ...(includeKeyMask && {
          maskedKey: sql<string | null>`case
            when char_length(${table.password}) >= 16
              then left(${table.password}, 2) || '••••••••' || right(${table.password}, 2)
            else null
          end`,
        }),
        hasCredential: sql<boolean>`coalesce(${table.password} <> '', false)`,
      })
      .from(table)
      .where(
        and(
          activeRecord(table),
          eq(table.id, id),
          eq(table.usage, "outbound_api"),
        ),
      );
    return identity;
  }

  async updateOutboundCredential(props: {
    id: string;
    secret: string | null;
    provider?: "openai" | "openrouter";
    updatedAt: Date;
  }) {
    const table = this.Table;
    const [identity] = await this.db
      .update(table)
      .set({
        password: props.secret,
        provider: props.provider,
        updatedAt: props.updatedAt,
      })
      .where(
        and(
          activeRecord(table),
          eq(table.id, props.id),
          eq(table.usage, "outbound_api"),
        ),
      )
      .returning({ id: table.id });
    return identity;
  }

  async findOutboundCredential(id: string) {
    const table = this.Table;
    await trackRepositoryRead(table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [identity] = await this.db
      .select({ secret: table.password })
      .from(table)
      .where(
        and(
          activeRecord(table),
          eq(table.id, id),
          eq(table.usage, "outbound_api"),
        ),
      );
    return identity;
  }

  async findInboundCredential(props: ICredentialQuery) {
    const table = this.Table;
    await trackRepositoryRead(
      table,
      this.db,
      props.field === "id"
        ? { and: [{ column: "id", method: "eq", value: props.value }] }
        : undefined,
    );
    const [identity] = await this.db
      .select({
        ...this.publicColumns,
        password: table.password,
        salt: table.salt,
        code: table.code,
      })
      .from(table)
      .where(
        and(
          activeRecord(table),
          this.readScope,
          eq(table.provider, props.provider),
          props.field === "email"
            ? sql`lower(${table.email}) = ${props.value}`
            : eq(table[props.field], props.value),
        ),
      )
      .limit(1);
    return identity as TCredential | undefined;
  }
}
