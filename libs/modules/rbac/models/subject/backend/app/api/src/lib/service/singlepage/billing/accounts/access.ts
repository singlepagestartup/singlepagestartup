import type { SubjectServiceDependencies } from "../../index";
import { criteria } from "../../ecommerce/customer-work/utils";

export type AccountServices = SubjectServiceDependencies<
  | "isAuthorizedService"
  | "authenticationMe"
  | "isAdmin"
  | "repository"
  | "findById"
>;

export class WalletAccess {
  constructor(readonly subject: AccountServices) {}

  async principal(id: string, token?: string) {
    if (
      !token ||
      (await this.subject.isAuthorizedService.getSubjectId(token)) !== id ||
      !(await this.subject.authenticationMe({ subjectId: id }))?.authenticated
    ) {
      throw new Error(
        "Permission error. A signed-in wallet subject is required",
      );
    }
    return id;
  }

  async wallet(actorId: string, walletId: string, ownerOnly = false) {
    const row =
      await this.subject.module.subjectsToBillingModuleWallets.forWallet(
        walletId,
      );
    if (
      !row ||
      (row.subjectId !== actorId &&
        (ownerOnly || !row.delegateIds.includes(actorId)))
    ) {
      throw new Error(
        "Permission error. This wallet is unavailable to the subject",
      );
    }
    return row;
  }

  async store(actorId: string, storeId: string) {
    const grants =
      await this.subject.module.subjectsToEcommerceModuleStores.find(
        criteria({
          subjectId: actorId,
          ecommerceModuleStoreId: storeId,
          variant: "owner",
        }),
      );
    if (!grants.length)
      throw new Error("Permission error. Store ownership required");
  }

  async buyer(actorId: string, orderId: string) {
    const grants =
      await this.subject.module.subjectsToEcommerceModuleOrders.find(
        criteria({
          subjectId: actorId,
          ecommerceModuleOrderId: orderId,
        }),
      );
    if (!grants.length)
      throw new Error(
        "Permission error. Purchase is unavailable to the subject",
      );
  }

  async seller(actorId: string, storeId: string, orderId: string) {
    await this.store(actorId, storeId);
    const grants = await this.subject.modules.ecommerce.storesToOrders.find(
      criteria({ storeId, orderId }),
    );
    if (!grants.length)
      throw new Error("Permission error. Order is unavailable in this Store");
  }

  async administrator(actorId: string) {
    if (!(await this.subject.isAdmin(actorId)))
      throw new Error("Permission error. Rate source administration required");
  }
}
