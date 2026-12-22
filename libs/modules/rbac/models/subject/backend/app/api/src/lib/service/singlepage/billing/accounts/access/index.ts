import type { SubjectServiceDependencies } from "../../../index";
import { criteria } from "../../../ecommerce/customer-work/utils";

export type AccountServices = SubjectServiceDependencies<
  | "isAuthorizedService"
  | "authenticationMe"
  | "isAdmin"
  | "repository"
  | "findById"
  | "ecommerceModuleOrderCancelSubscriptionRenewal"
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

  async wallet(actorId: string, walletId: string) {
    const row =
      await this.subject.module.subjectsToBillingModuleWallets.forWallet(
        walletId,
      );
    if (row?.subjectId !== actorId) {
      throw new Error(
        "Permission error. This wallet is unavailable to the subject",
      );
    }
    return row;
  }

  async verifyOperationKey(
    actorId: string,
    walletId: string,
    operationType: "exchange" | "transfer" | "payout" | "checkout",
    operationKey: string,
  ) {
    const receipts = await this.subject.modules.billing.transaction.findReceipt(
      criteria({ operationType, operationKey }),
    );
    if (
      !receipts.some(
        (row) =>
          row.walletPosting && row.walletPosting.senderWalletId !== walletId,
      )
    )
      return;
    const owned =
      await this.subject.module.subjectsToBillingModuleWallets.accessible(
        actorId,
      );
    const otherWallets = new Set(
      owned
        .map((row) => row.billingModuleWalletId)
        .filter((id) => id !== walletId),
    );
    if (
      receipts.some(
        (row) =>
          row.walletPosting &&
          otherWallets.has(row.walletPosting.senderWalletId),
      )
    ) {
      throw new Error(
        "Conflict error. Operation key already used for another wallet",
      );
    }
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

  async storeWallets(actorId: string, storeId: string) {
    if (!(await this.subject.isAdmin(actorId))) {
      await this.store(actorId, storeId);
    }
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
}
