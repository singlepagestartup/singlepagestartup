import type { Repository } from "../../repository";
import { createModule } from "../module";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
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
    const history = await this.repository.hasConnectionExecution(record.id);
    if (history || record.variant === "provider-connection-history") {
      throw new Error(
        "Conflict error. The provider connection is retained for its history",
      );
    }
  }

  declare repository: Repository;

  notificationEmail(subjectId: string) {
    return this.repository.notificationEmail(subjectId);
  }

  records() {
    return new Records(this).withAppAssembly(this.appAssembly);
  }

  withProviderSubjectLock<T>(subjectId: string, operation: () => Promise<T>) {
    return this.repository.withProviderSubjectLock(subjectId, operation);
  }

  updateProviderConnection(
    ...args: Parameters<Repository["updateProviderConnection"]>
  ) {
    return this.repository.updateProviderConnection(...args);
  }

  createProviderConnection(
    ...args: Parameters<Repository["createProviderConnection"]>
  ): ReturnType<Repository["createProviderConnection"]> {
    return this.repository.createProviderConnection(...args);
  }

  providerConnection(subjectId: string) {
    return this.repository.providerConnection(subjectId);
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
