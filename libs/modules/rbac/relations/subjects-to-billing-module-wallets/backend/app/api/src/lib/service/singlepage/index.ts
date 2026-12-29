import { createService as createPostings } from "@sps/billing/relations/transactions-to-wallets/backend/app/api/src/lib/bootstrap";
import { inject, injectable } from "inversify";
import { CRUDService, DI } from "@sps/shared-backend-api";
import type { IModel } from "@sps/rbac/relations/subjects-to-billing-module-wallets/sdk/model";
import { Repository } from "../../repository";

@injectable()
export class Service extends CRUDService<IModel> {
  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: IModel,
  ) {
    if (
      action !== "restore" &&
      (await createPostings(this.appAssembly).walletHasPostings(
        record.billingModuleWalletId,
      ))
    ) {
      throw new Error("Conflict error. A posted wallet must retain its owner");
    }
  }

  declare repository: Repository;

  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }
  override async update(props: { id: string; data: Partial<IModel> }) {
    return this.repository.withOwnershipLock(props.id, async (owner) => {
      if (
        owner &&
        ((props.data.subjectId && props.data.subjectId !== owner.subjectId) ||
          (props.data.billingModuleWalletId &&
            props.data.billingModuleWalletId !== owner.billingModuleWalletId))
      )
        throw new Error("Conflict error. A wallet keeps its original owner");
      return super.update(props);
    });
  }
  defaultWallet(subjectId: string) {
    return this.repository.defaultWallet(subjectId);
  }
  accessible(subjectId: string) {
    return this.repository.accessible(subjectId);
  }

  forWallet(walletId: string) {
    return this.repository.forWallet(walletId);
  }

  ensureDefaultWallet(subjectId: string) {
    return this.repository.ensureDefaultWallet(subjectId);
  }
}
