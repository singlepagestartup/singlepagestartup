import { createModule } from "../module";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService, type IDeleteRecord } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-roles/backend/repository/database";
import type { Repository } from "../../repository";
type IGrant = typeof Table.$inferSelect;
export interface IFulfillmentGrant {
  id: string;
  subjectId: string;
  orderId: string;
}
export interface IRevocationDependencies {
  revoke(grant: IGrant): Promise<void>;
  canFulfill(grant: IGrant, scope: IFulfillmentGrant): Promise<boolean>;
}
@injectable()
@injectFromBase()
export class Service extends CRUDService<IGrant> {
  storedAssignments(by: { subjectId: string } | { roleId: string }) {
    return (this.repository as Repository).storedAssignments(by);
  }
  async hasRetainedPersonalRole(subjectId: string) {
    const retained = await this.storedAssignments({ subjectId });
    return (
      (
        await this.module.role.personalRoles(
          retained.map((link) => link.roleId),
        )
      ).length > 0
    );
  }

  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (action !== "restore") {
      return;
    }
    const role = this.module.role;
    const personal = (await role.personalRoles([record.roleId])).length > 0;
    if (
      await role.module.rolesToEcommerceModuleProducts.hasStoredRole(
        record.roleId,
      )
    ) {
      throw new Error(
        "Conflict error. A revoked product role must be granted by fulfillment",
      );
    }
    if (
      personal &&
      (await this.storedAssignments({ roleId: record.roleId })).some(
        (link) => !link.deletedAt,
      )
    ) {
      throw new Error("Conflict error. Personal role already assigned");
    }
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  async assignmentsForAccess(subjectId: string) {
    const links = await this.find({
      params: {
        filters: {
          and: [{ column: "subjectId", method: "eq", value: subjectId }],
        },
      },
    });
    if (!links.length) return [];
    const roles = await this.module.role.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: links.map((link) => link.roleId),
            },
          ],
        },
      },
    });
    const assigned = new Set(roles.map((role) => role.id));
    return links.filter((link) => assigned.has(link.roleId));
  }

  private revocation?: IRevocationDependencies;
  configureRevocation(dependencies: IRevocationDependencies) {
    this.revocation = dependencies;
  }
  private configured() {
    if (!this.revocation) {
      throw new Error(
        "Configuration error. Subject role revocation is not configured",
      );
    }
    return this.revocation;
  }
  override async delete(props: IDeleteRecord): Promise<IGrant> {
    const dependencies = this.configured();
    const before = await this.findById(props);
    if (!before) {
      return super.delete(props);
    }
    return (this.repository as Repository).withSubjectGrantTransaction(
      before.subjectId,
      async () => {
        const grant = await this.findById(props);
        if (!grant) {
          return super.delete(props);
        }
        if (grant.subjectId !== before.subjectId) {
          throw new Error(
            "Conflict error. Grant owner changed during revocation",
          );
        }
        await dependencies.revoke(grant);
        return super.delete(props);
      },
    );
  }
  override async update(props: {
    id: string;
    data: Partial<IGrant>;
  }): Promise<IGrant | null> {
    const { subjectId, roleId } = props.data;
    if (subjectId === undefined && roleId === undefined) {
      return super.update(props);
    }
    const dependencies = this.configured();
    const before = await this.findById(props);
    if (!before) {
      return super.update(props);
    }
    return (this.repository as Repository).withSubjectGrantTransaction(
      before.subjectId,
      async () => {
        const grant = await this.findById(props);
        if (!grant) {
          return super.update(props);
        }
        if (grant.subjectId !== before.subjectId) {
          throw new Error(
            "Conflict error. Grant owner changed during reassignment",
          );
        }
        if (
          (subjectId !== undefined && subjectId !== grant.subjectId) ||
          (roleId !== undefined && roleId !== grant.roleId)
        ) {
          await dependencies.revoke(grant);
        }
        return super.update(props);
      },
    );
  }
  /** Internal fulfillment capability; no REST route or request flag invokes it. */
  async deleteForOrderFulfillment(scope: IFulfillmentGrant): Promise<IGrant> {
    const dependencies = this.configured();
    return (this.repository as Repository).withSubjectGrantTransaction(
      scope.subjectId,
      async () => {
        const grant = await this.findById({ id: scope.id });
        if (
          !grant ||
          grant.subjectId !== scope.subjectId ||
          grant.variant === "permanent" ||
          !(await dependencies.canFulfill(grant, scope))
        ) {
          throw new Error(
            "Permission error. Owned order fulfillment scope could not be verified",
          );
        }
        return super.delete({ id: scope.id });
      },
    );
  }
}
