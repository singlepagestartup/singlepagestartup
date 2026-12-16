import "reflect-metadata";
import { and, eq, getTableColumns, inArray, ne, or, sql } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/identity/backend/repository/database";
import type { IModel } from "@sps/rbac/models/identity/sdk/model";
import { isUniqueConstraintError } from "@sps/backend-utils";

const emailEvidenceColumns = {
  id: Table.id,
  provider: Table.provider,
  email: Table.email,
  account: Table.account,
  emailVerifiedAt: Table.emailVerifiedAt,
};

const emailProviders = ["email_and_password", "oauth_google"] as const;

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override get readScope() {
    return eq(Table.usage, "inbound");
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

  async emailIdentities({ email }: { email: string }) {
    // A case-sensitive dependency key would miss older mixed-case addresses.
    await trackRepositoryRead(this.Table, this.db);
    return (
      this.db
        .select(emailEvidenceColumns)
        .from(this.Table)
        .where(
          and(
            this.readScope,
            inArray(this.Table.provider, emailProviders),
            sql`lower(${this.Table.email}) = ${email}`,
          ),
        )
        // One per provider is valid. An extra row proves ambiguous ownership.
        .limit(emailProviders.length + 1)
    );
  }

  async emailIdentityEvidence({ id }: { id: string }) {
    await trackRepositoryRead(this.Table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [identity] = await this.db
      .select(emailEvidenceColumns)
      .from(this.Table)
      .where(
        and(
          this.readScope,
          eq(this.Table.id, id),
          inArray(this.Table.provider, emailProviders),
        ),
      )
      .limit(1);
    return identity ?? null;
  }

  async createEmailIdentity(props: {
    data: typeof Table.$inferInsert;
    emailVerifiedAt: Date | null;
  }): Promise<IModel> {
    return this.writeCredentialRecord(async () => {
      const data = this.insertSchema.parse(props.data);
      const [identity] = await this.db
        .insert(this.Table)
        .values({ ...data, emailVerifiedAt: props.emailVerifiedAt })
        .returning(this.publicColumns);
      return this.selectSchema.parse(identity) as IModel;
    });
  }

  async setVerifiedPasswordEmail(props: {
    id: string;
    currentEmail: string;
    email: string;
    verifiedAt: Date;
  }): Promise<IModel | null> {
    return this.writeCredentialRecord(async () => {
      const [identity] = await this.db
        .update(this.Table)
        .set({
          email: props.email,
          emailVerifiedAt: props.verifiedAt,
          ...(props.email !== props.currentEmail ? { code: null } : {}),
          updatedAt: props.verifiedAt,
        })
        .where(
          and(
            this.writeScope,
            eq(this.Table.id, props.id),
            eq(this.Table.provider, "email_and_password"),
            sql`lower(${this.Table.email}) = ${props.currentEmail}`,
            ne(this.Table.password, ""),
            ne(this.Table.salt, ""),
          ),
        )
        .returning(this.publicColumns);
      return identity ? (this.selectSchema.parse(identity) as IModel) : null;
    });
  }

  async setGoogleSignInEmail(props: {
    id: string;
    account: string;
    email: string | null;
    verifiedAt: Date | null;
  }): Promise<IModel | null> {
    return this.writeCredentialRecord(async () => {
      const [identity] = await this.db
        .update(this.Table)
        .set({
          email: props.email,
          emailVerifiedAt:
            props.verifiedAt ??
            sql`case when lower(${this.Table.email}) = ${props.email}
              then ${this.Table.emailVerifiedAt} else null end`,
          updatedAt: new Date(),
        })
        .where(
          and(
            this.writeScope,
            eq(this.Table.id, props.id),
            eq(this.Table.provider, "oauth_google"),
            eq(this.Table.account, props.account),
          ),
        )
        .returning(this.publicColumns);
      return identity ? (this.selectSchema.parse(identity) as IModel) : null;
    });
  }

  async updateIdentityBinding(props: {
    id: string;
    data: Partial<typeof Table.$inferInsert>;
    expectedProvider: string;
  }): Promise<typeof Table.$inferSelect | null> {
    return this.writeCredentialRecord(async () => {
      const supplied = this.prepareWritableData({ ...props.data });
      const data = this.insertSchema.partial().parse(supplied);
      for (const field of Object.keys(data)) {
        if (supplied[field] === undefined) {
          delete data[field];
        }
      }
      const bindingChanged = or(
        props.data.email === undefined
          ? undefined
          : sql`lower(${this.Table.email}) is distinct from lower(${data.email}::text)`,
        props.data.account === undefined
          ? undefined
          : sql`${this.Table.account} is distinct from ${data.account}`,
        props.data.provider === undefined
          ? undefined
          : sql`${this.Table.provider} is distinct from ${data.provider}`,
      );
      const [identity] = await this.db
        .update(this.Table)
        .set({
          ...data,
          emailVerifiedAt: sql`case when ${bindingChanged}
            then null else ${this.Table.emailVerifiedAt} end`,
          code: sql`case when ${bindingChanged} then null else ${this.Table.code} end`,
        })
        .where(
          and(
            this.writeScope,
            eq(this.Table.id, props.id),
            eq(this.Table.provider, props.expectedProvider),
          ),
        )
        .returning(this.publicColumns);
      return identity
        ? (this.selectSchema.parse(identity) as typeof Table.$inferSelect)
        : null;
    });
  }

  private async writeCredentialRecord<T>(
    operation: () => Promise<T>,
  ): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw Object.assign(
          new Error("Conflict error. Entity already exists"),
          {
            code: "23505",
          },
        );
      }
      throw new Error("Credential record operation failed");
    }
  }

  async outboundProvider(id: string, requireCredential = false) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "eq", value: id }],
    });
    const [identity] = await this.db
      .select({ provider: Table.provider })
      .from(Table)
      .where(
        and(
          eq(Table.id, id),
          eq(Table.usage, "outbound_api"),
          requireCredential ? ne(Table.password, "") : undefined,
        ),
      );
    return identity;
  }

  // SENSITIVE: raw provider keys are reusable credentials. Keep parameterized
  // SQL and its errors inside this repository; a Drizzle error includes params.
  async createOutbound(provider: "openai" | "openrouter", secret: string) {
    try {
      const [identity] = await this.db
        .insert(Table)
        .values({ usage: "outbound_api", provider, password: secret })
        .returning({ id: Table.id });
      return identity;
    } catch {
      throw new Error("Could not save provider credential");
    }
  }

  async replaceOutboundCredential(id: string, secret: string | null) {
    const updated = await this.db
      .update(Table)
      .set({ password: secret, updatedAt: new Date() })
      .where(and(eq(Table.id, id), eq(Table.usage, "outbound_api")))
      .returning({ id: Table.id })
      .catch(() => {
        throw new Error("Could not update provider credential");
      });
    if (!updated.length) throw new Error("Not found. Provider identity");
  }

  // SENSITIVE: only ProviderConnections may read this value after checking
  // the dispatch or reconciliation binding under the agent Subject lock. Never include
  // it in an Identity DTO, Execution, Action, prompt, event, cache or log.
  async credentialForDispatch(id: string) {
    const [identity] = await this.db
      .select({ secret: Table.password })
      .from(Table)
      .where(and(eq(Table.id, id), eq(Table.usage, "outbound_api")));
    if (!identity?.secret) throw new Error("Provider credential unavailable");
    return identity.secret;
  }

  async passwordIdentity(field: "email" | "id", value: string) {
    const [identity] = await this.db
      .select()
      .from(Table)
      .where(
        and(
          eq(Table.usage, "inbound"),
          eq(Table.provider, "email_and_password"),
          field === "email"
            ? sql`lower(${Table.email}) = ${value}`
            : eq(Table.id, value),
        ),
      );
    return identity;
  }

  async passwordResetIdentity(code: string) {
    const [identity] = await this.db
      .select({ id: Table.id, password: Table.password, salt: Table.salt })
      .from(Table)
      .where(
        and(
          eq(Table.usage, "inbound"),
          eq(Table.provider, "email_and_password"),
          eq(Table.code, code),
        ),
      );
    return identity;
  }
}
