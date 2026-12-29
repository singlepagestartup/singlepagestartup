import type { Service as Subject } from "../../index";
import { criteria } from "../customer-work/utils";

const managerRoles = ["crm-manager", "crm-manager-finance"];
const managerVariants = new Set(["owner", ...managerRoles]);
export function catalogAccess(variants: string[]) {
  const owner = variants.includes("owner");
  return {
    canManageCatalog: owner,
    canReadCosts: owner || variants.includes("crm-manager-finance"),
    canManageTasks: variants.some((variant) => managerVariants.has(variant)),
  };
}

const employeeVariants = [...managerRoles, "crm-worker", "crm-agent"];
const workerVariants = new Set(["owner", ...employeeVariants]);
export class Service {
  constructor(protected readonly subject: Subject) {}

  async humanStoreOwnerIds(storeId: string) {
    const grants =
      await this.subject.module.subjectsToEcommerceModuleStores.find(
        criteria({ ecommerceModuleStoreId: storeId, variant: "owner" }),
      );
    const ids = [...new Set(grants.map((grant) => grant.subjectId))];
    if (!ids.length) {
      return [];
    }
    const people = await this.subject.find({
      params: {
        filters: { and: [{ column: "id", method: "inArray", value: ids }] },
      },
    });
    return people
      .filter(
        ({ variant }) => !["agent", "anonymous", "hidden"].includes(variant),
      )
      .map(({ id }) => id)
      .sort();
  }

  readonly employeeVariants = employeeVariants;
  isManager(variant: string) {
    return managerVariants.has(variant);
  }
  isWorker(variant: string) {
    return workerVariants.has(variant);
  }
  async grants(input: { subjectId?: string; storeId?: string }) {
    const and: {
      column: "subjectId" | "ecommerceModuleStoreId";
      method: "eq";
      value: string;
    }[] = [];
    if (!input.subjectId && !input.storeId)
      throw new Error("Permission error. A subject or store ID is required");
    if (input.subjectId) {
      and.push({ column: "subjectId", method: "eq", value: input.subjectId });
    }
    if (input.storeId) {
      and.push({
        column: "ecommerceModuleStoreId",
        method: "eq",
        value: input.storeId,
      });
    }

    const grants =
      await this.subject.module.subjectsToEcommerceModuleStores.find({
        params: { filters: { and } },
      });
    return grants.filter(
      (row) =>
        (!("subjectId" in input) || row.subjectId === input.subjectId) &&
        (!input.storeId || row.ecommerceModuleStoreId === input.storeId),
    );
  }

  async access(actorId: string, storeId: string) {
    const access = await this.taskAccess(actorId, storeId);
    if (!access.canManageTasks) {
      throw new Error("Permission error. Store CRM access is required");
    }
    return access;
  }

  async taskAccess(actorId: string, storeId: string) {
    const grants = await this.grants({ subjectId: actorId, storeId });
    const canManageTasks = grants.some(({ variant }) =>
      managerVariants.has(variant),
    );
    const { canReadCosts } = catalogAccess(grants.map((row) => row.variant));
    if (
      !canManageTasks &&
      !grants.some(({ variant }) => variant === "crm-worker")
    ) {
      throw new Error("Permission error. Store CRM access is required");
    }
    const canManageEmployees = grants.some(
      ({ variant }) => variant === "owner",
    );
    return { canManageTasks, canReadCosts, canManageEmployees };
  }

  async assertOwner(actorId: string, storeId: string) {
    if (!(await this.isStoreOwner(actorId, storeId))) {
      throw new Error("Permission error. Store ownership is required");
    }
  }

  async isStoreOwner(actorId: string, storeId: string) {
    return this.subject.storeEmployees.canManage(actorId, storeId);
  }
}
