import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";
import type { Repository } from "../../repository";
import { createModule } from "../module";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService, trackLinkedProjection } from "@sps/shared-backend-api";
import { Records } from "../startup/records";
import { Table } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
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
    const { createService } =
      await import("@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap");
    const history = await createService(
      this.appAssembly,
    ).hasConnectionExecution(record.id);
    if (history || record.variant === "provider-connection-history") {
      throw new Error(
        "Conflict error. The provider connection is retained for its history",
      );
    }
  }

  declare repository: Repository;

  async notificationEmail(subjectId: string) {
    const links = this.readProjection("notification_links");
    const identity = this.module.identity.readProjection(
      "notification_identity",
    );
    await Promise.all([
      links.track({
        and: [{ column: "subjectId", method: "eq", value: subjectId }],
      }),
      identity.track(),
    ]);
    const link = links.records;
    const target = identity.records;
    const [row] = await this.readQueries
      .select({ email: target.email })
      .from(link)
      .innerJoin(target, eq(link.identityId, target.id))
      .where(
        and(
          eq(link.subjectId, subjectId),
          eq(link.variant, "default"),
          eq(target.usage, "inbound"),
          eq(target.variant, "default"),
          inArray(target.provider, ["email_and_password", "oauth_google"]),
          isNotNull(target.email),
        ),
      )
      .orderBy(asc(link.orderIndex), asc(link.createdAt), asc(link.id))
      .limit(1);
    return row?.email ?? undefined;
  }

  records() {
    return new Records(this).withAppAssembly(this.appAssembly);
  }

  withProviderSubjectLock<T>(subjectId: string, operation: () => Promise<T>) {
    return this.repository.withProviderSubjectLock(subjectId, operation);
  }

  async updateProviderConnection(
    ...args: Parameters<Repository["updateProviderConnection"]>
  ) {
    const updated = await this.repository.updateProviderConnection(...args);
    return updated ? this.providerConnection(args[0]) : undefined;
  }

  createProviderConnection(
    data: Parameters<Repository["createProviderConnection"]>[0],
  ): ReturnType<Repository["createProviderConnection"]> {
    return this.withProviderSubjectLock(data.subjectId, async () => {
      const current = await this.providerConnection(data.subjectId);
      if (current?.active) {
        throw new Error(
          "Conflict error. Subject already has an active provider connection",
        );
      }
      return this.repository.createProviderConnection(data, current?.id);
    });
  }

  providerReceiptProjection(alias: string) {
    return this.repository.providerReceiptProjection(alias);
  }

  providerConnectionProjection(alias: string) {
    return this.repository.providerConnectionProjection(alias);
  }

  async providerConnection(subjectId: string) {
    const links = this.providerConnectionProjection("provider_links");
    const identity =
      this.module.identity.outboundProviderProjection("provider_identity");
    const link = links.records;
    const connection = eq(link.subjectId, subjectId);
    await links.track({
      and: [{ column: "subjectId", method: "eq", value: subjectId }],
    });
    await trackLinkedProjection(
      this.readQueries,
      link,
      link.identityId,
      connection,
      identity,
    );
    const [row] = await this.readQueries
      .select({
        id: link.id,
        subjectId: link.subjectId,
        identityId: link.identityId,
        label: link.label,
        externalAccount: link.externalAccount,
        version: link.version,
        active: link.active,
        models: link.terms,
      })
      .from(link)
      .innerJoin(identity.records, eq(identity.records.id, link.identityId))
      .where(connection);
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

  historicalProviderConnection(id: string) {
    return this.repository.historicalProviderConnection(id);
  }

  private assertLoginVariant(variant: unknown) {
    if (typeof variant === "string" && variant.startsWith("provider-")) {
      throw new Error(
        "Permission error. Manage provider identities through the Subject provider connection",
      );
    }
  }

  private async assertLoginIdentity(identityId: string | undefined) {
    if (identityId) {
      const identity = await this.module.identity.findById({ id: identityId });
      if (!identity) {
        throw new Error(
          "Permission error. An inbound identity is required for sign-in",
        );
      }
      return identity;
    }
    return undefined;
  }

  protected override async insert(data: any) {
    this.assertLoginVariant(data.variant);
    await this.assertLoginIdentity(data.identityId);
    return super.insert(data);
  }

  override async update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect>;
  }) {
    this.assertLoginVariant(props.data.variant);
    const targetIdentity = await this.assertLoginIdentity(
      props.data.identityId,
    );
    if (
      props.data.subjectId === undefined &&
      props.data.identityId === undefined
    ) {
      const updated = await this.repository.consumeFirstByField(
        "id",
        props.id,
        props.data,
      );
      return updated ?? null;
    }

    const existing = await this.findById({ id: props.id });
    if (!existing) {
      return null;
    }

    const movesSubject =
      props.data.subjectId !== undefined &&
      props.data.subjectId !== existing.subjectId;
    const changesIdentity =
      props.data.identityId !== undefined &&
      props.data.identityId !== existing.identityId;
    if (movesSubject || changesIdentity) {
      const currentIdentity = await this.assertLoginIdentity(
        existing.identityId,
      );
      if (
        currentIdentity?.provider !== "email" ||
        (targetIdentity && targetIdentity.provider !== "email")
      ) {
        throw new Error(
          "Permission error. Sign-in Identity links cannot be reassigned",
        );
      }
    }

    const updated = await this.repository.consumeFirstByField(
      "id",
      props.id,
      props.data,
      {
        and: [
          { column: "subjectId", method: "eq", value: existing.subjectId },
          { column: "identityId", method: "eq", value: existing.identityId },
        ],
      },
    );
    return updated ?? null;
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }
}
