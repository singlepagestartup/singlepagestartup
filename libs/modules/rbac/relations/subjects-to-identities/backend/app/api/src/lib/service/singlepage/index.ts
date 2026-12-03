import type { Repository } from "../../repository";
import { createModule } from "../module";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";
import { providerIdentityRelationVariants } from "@sps/rbac/relations/subjects-to-identities/sdk/model";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  declare repository: Repository;

  adminRecords(...args: Parameters<Repository["adminRecords"]>) {
    return this.repository.adminRecords(...args);
  }

  async deleteAdminRecord(id: string) {
    const record = await this.repository.findProviderAdminRecord(id);
    if (!record?.storeId) {
      throw new Error("Not found. Provider identity relation");
    }

    const { storeId, variant, identityId } = record;
    return this.withProviderStoreLock(storeId, async () => {
      if (variant === "provider-connection") {
        const hasAssignments = await this.repository.hasProviderAssignments(
          storeId,
          identityId,
        );
        if (hasAssignments) {
          throw new Error(
            "Conflict error. Delete this connection's provider assignments and defaults first",
          );
        }

        const hasPendingExecutions =
          await this.repository.hasPendingProviderExecutions(id);
        if (hasPendingExecutions) {
          throw new Error(
            "Conflict error. Resolve this connection's pending funded executions first",
          );
        }
      }

      const deleted = await this.repository.deleteAdminRecord(id);
      if (!deleted) {
        throw new Error("Not found. Provider identity relation");
      }
      if (variant === "provider-connection")
        await this.repository.removeConnectionOwner(identityId);
      return { ...deleted, storeId, ownerId: record.ownerId };
    });
  }

  withProviderStoreLock<T>(storeId: string, operation: () => Promise<T>) {
    return this.repository.withProviderStoreLock(storeId, operation);
  }

  setProviderAssignment(
    ...args: Parameters<Repository["setProviderAssignment"]>
  ) {
    return this.repository.setProviderAssignment(...args);
  }

  removeProviderAssignment(
    ...args: Parameters<Repository["removeProviderAssignment"]>
  ) {
    return this.repository.removeProviderAssignment(...args);
  }

  updateProviderConnection(
    ...args: Parameters<Repository["updateProviderConnection"]>
  ) {
    return this.repository.updateProviderConnection(...args);
  }

  createProviderConnection(
    ...args: Parameters<Repository["createProviderConnection"]>
  ) {
    return this.repository.createProviderConnection(...args);
  }

  providerAssignments(...args: Parameters<Repository["providerAssignments"]>) {
    return this.repository.providerAssignments(...args);
  }

  providerConnections(...args: Parameters<Repository["providerConnections"]>) {
    return this.repository.providerConnections(...args);
  }

  private assertLoginVariant(variant: unknown) {
    if (providerIdentityRelationVariants.some((value) => value === variant)) {
      throw new Error(
        "Permission error. Provider identities are managed by their store owner",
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
