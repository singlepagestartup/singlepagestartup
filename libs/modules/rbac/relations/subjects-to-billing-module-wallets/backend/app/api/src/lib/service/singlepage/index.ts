import { inject, injectable } from "inversify";
import { CRUDService, DI } from "@sps/shared-backend-api";
import type { IModel } from "@sps/rbac/relations/subjects-to-billing-module-wallets/sdk/model";
import { Repository } from "../../repository";

@injectable()
export class Service extends CRUDService<IModel> {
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
  override async delete(props: { id: string }) {
    return this.repository.withOwnershipLock(props.id, async (owner) => {
      if (
        owner &&
        (await this.repository.walletHasPostings(owner.billingModuleWalletId))
      )
        throw new Error(
          "Conflict error. A posted wallet must retain its owner",
        );
      return super.delete(props);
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
