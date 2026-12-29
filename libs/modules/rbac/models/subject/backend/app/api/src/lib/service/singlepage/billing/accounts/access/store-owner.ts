import type { AccessServices } from "./index";
import { criteria, inIds } from "../../../ecommerce/customer-work/utils";

export class StoreOwner {
  constructor(protected readonly subject: AccessServices) {}

  async read(actorId: string, storeId?: string) {
    const grants =
      await this.subject.module.subjectsToEcommerceModuleStores.find(
        criteria({
          subjectId: actorId,
          variant: "owner",
          ...(storeId ? { ecommerceModuleStoreId: storeId } : {}),
        }),
      );
    if (!grants.length) {
      return [];
    }
    return this.subject.modules.ecommerce.store.find(
      inIds(
        "id",
        grants.map((row) => row.ecommerceModuleStoreId),
      ),
    );
  }

  async check(actorId: string, storeId: string) {
    const store = (await this.read(actorId, storeId)).find(
      (row) => row.id === storeId,
    );
    if (!store) {
      throw new Error("Permission error. Store ownership required");
    }
    return store;
  }
}
