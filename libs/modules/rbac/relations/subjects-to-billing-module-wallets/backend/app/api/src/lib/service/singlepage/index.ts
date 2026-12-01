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
  defaultWallet(subjectId: string) {
    return this.repository.defaultWallet(subjectId);
  }
  accessible(subjectId: string) {
    return this.repository.accessible(subjectId);
  }

  forWallet(walletId: string) {
    return this.repository.forWallet(walletId);
  }

  setDelegateAccess(
    owner: IModel,
    delegateSubjectId: string,
    granted: boolean,
  ) {
    const delegates = new Set(owner.delegateIds);
    if (granted) delegates.add(delegateSubjectId);
    else delegates.delete(delegateSubjectId);
    return this.update({
      id: owner.id,
      data: { delegateIds: [...delegates].sort() },
    });
  }

  ensureDefaultWallet(subjectId: string) {
    return this.repository.ensureDefaultWallet(subjectId);
  }
}
