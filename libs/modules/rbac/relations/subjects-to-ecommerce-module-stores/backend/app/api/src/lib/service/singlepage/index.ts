import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService, type IDeleteRecord } from "@sps/shared-backend-api";
import { createService as createCustomers } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores-to-subjects/backend/app/api/src/lib/bootstrap";
import type { Repository } from "../../repository";
import { Table } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/backend/repository/database";

type IStoreMembership = Pick<
  typeof Table.$inferSelect,
  "subjectId" | "ecommerceModuleStoreId" | "variant"
>;
type TOwnerChange = (storeId: string, subjectId: string) => Promise<void>;

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  // CRUDService.withRepository shares this binding with scoped service instances.
  private readonly ownerBinding: { change?: TOwnerChange } = {};

  configureOwnerChange(callback: TOwnerChange) {
    this.ownerBinding.change = callback;
  }

  async ownerChanged(row: IStoreMembership) {
    if (row.variant === "owner") {
      await this.ownerBinding.change?.(
        row.ecommerceModuleStoreId,
        row.subjectId,
      );
    }
  }

  protected override insert(data: Record<string, unknown>) {
    if (data.variant !== "owner" || !this.ownerBinding.change) {
      return super.insert(data);
    }
    return this.repository.inTransaction(async () => {
      const membership = await super.insert(data);
      await this.ownerChanged(membership);
      return membership;
    });
  }

  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (record.variant === "assistant") {
      throw new Error(
        "Forbidden error. Store assistants are managed by customer work",
      );
    }
  }

  declare repository: Repository;
  async lockMemberships(actorId: string, storeIds: string[]) {
    await this.repository.lockMemberships(actorId, storeIds);
  }
  private get customers() {
    return createCustomers(this.appAssembly);
  }

  async forCustomer(customerId: string, storeId: string) {
    const links = await this.customers.find({
      params: {
        filters: {
          and: [
            { column: "variant", method: "eq", value: "customer" },
            { column: "subjectId", method: "eq", value: customerId },
          ],
        },
      },
    });
    if (!links.length) return [];
    return super.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: links.map((x) => x.subjectsToEcommerceModuleStoresId),
            },
            { column: "ecommerceModuleStoreId", method: "eq", value: storeId },
            { column: "variant", method: "eq", value: "assistant" },
          ],
        },
      },
    });
  }

  private async withCustomers(records: (typeof Table.$inferSelect)[]) {
    const assistants = records.filter((row) => row.variant === "assistant");
    const links = assistants.length
      ? await this.customers.find({
          params: {
            filters: {
              and: [
                { column: "variant", method: "eq", value: "customer" },
                {
                  column: "subjectsToEcommerceModuleStoresId",
                  method: "inArray",
                  value: assistants.map(({ id }) => id),
                },
              ],
            },
          },
        })
      : [];
    const customers = new Map<string, string>();
    for (const link of links) {
      const current = customers.get(link.subjectsToEcommerceModuleStoresId);
      if (current && current !== link.subjectId)
        throw new Error(
          "Conflict error. Store assistant has multiple customers",
        );
      customers.set(link.subjectsToEcommerceModuleStoresId, link.subjectId);
    }
    return records.map((row) => ({
      ...row,
      customerSubjectId: customers.get(row.id) ?? null,
    }));
  }

  async findWithCustomers(props?: Parameters<Repository["find"]>[0]) {
    return this.withCustomers(await super.find(props));
  }

  async bindAssistant(input: {
    subjectId: string;
    customerSubjectId: string;
    ecommerceModuleStoreId: string;
  }) {
    const { subjectId, customerSubjectId, ecommerceModuleStoreId } = input;
    if (subjectId === customerSubjectId)
      throw new Error(
        "Validation error. Customer cannot be their own assistant",
      );
    return this.repository.withAssistantLock(
      ecommerceModuleStoreId,
      customerSubjectId,
      async () => {
        const [existing] = await this.forCustomer(
          customerSubjectId,
          ecommerceModuleStoreId,
        );
        if (existing) {
          if (existing.subjectId !== subjectId)
            throw new Error(
              "Conflict error. Customer already has a store assistant",
            );
          return existing;
        }
        const row = await this.insert({
          subjectId,
          ecommerceModuleStoreId,
          variant: "assistant",
        });
        await this.customers.create({
          data: {
            subjectsToEcommerceModuleStoresId: row.id,
            subjectId: customerSubjectId,
            variant: "customer",
          },
        });
        return row;
      },
    );
  }

  override async create(props: { data: Partial<typeof Table.$inferInsert> }) {
    this.assertOrdinaryRole(props.data);
    return super.create(props);
  }

  override async findOrCreate(props: {
    data: Partial<typeof Table.$inferInsert>;
  }) {
    this.assertOrdinaryRole(props.data);
    return super.findOrCreate(props);
  }

  override async update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect>;
  }) {
    this.assertOrdinaryRole(props.data);
    return this.repository.inTransaction(async () => {
      const locked = await this.repository.lockRecord(props.id);
      if (!locked) {
        return null;
      }
      const current = await this.findById({ id: props.id });
      if (!current) {
        return null;
      }
      this.assertOrdinaryRole(current);
      const next = await super.update(props);
      if (
        next &&
        (current.variant !== next.variant ||
          current.subjectId !== next.subjectId ||
          current.ecommerceModuleStoreId !== next.ecommerceModuleStoreId)
      ) {
        await this.ownerChanged(current);
        await this.ownerChanged(next);
      }
      return next;
    });
  }

  override async delete(props: IDeleteRecord) {
    const current = await this.findById(props);
    if (current) {
      this.assertOrdinaryRole(current);
    }
    return super.delete(props);
  }

  private assertOrdinaryRole(data: Partial<typeof Table.$inferSelect>) {
    if (
      data.variant === "assistant" ||
      Reflect.get(data, "customerSubjectId") != null
    ) {
      throw new Error(
        "Forbidden error. Store assistants are managed by customer work",
      );
    }
  }
}
