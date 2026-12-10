import type { Repository } from "../../repository";
import { createModule } from "../module";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  declare repository: Repository;

  notificationEmail(subjectId: string) {
    return this.repository.notificationEmail(subjectId);
  }

  adminRecords(...args: Parameters<Repository["adminRecords"]>) {
    return this.repository.adminRecords(...args);
  }

  deleteAdminRecord(id: string) {
    return this.repository.deleteAdminRecord(id);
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
    }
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
    await this.assertLoginIdentity(props.data.identityId);
    const updated = await this.repository.consumeFirstByField(
      "id",
      props.id,
      props.data,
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
