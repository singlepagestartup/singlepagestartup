import "reflect-metadata";
import { and, eq, ne } from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/identity/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override get readScope() {
    return eq(Table.usage, "inbound");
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
          eq(Table[field], value),
        ),
      );
    return identity;
  }

  async passwordResetIdentity(code: string) {
    const [identity] = await this.db
      .select({ id: Table.id })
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
