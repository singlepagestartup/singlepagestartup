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
      (await this.repository.walletHasPostings(record.billingModuleWalletId))
    ) {
      throw new Error("Conflict error. A posted wallet must retain its owner");
    }
  }

  declare repository: Repository;

  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }
  private onWalletCreated?: (
    subjectId: string,
    walletId: string,
  ) => Promise<void>;
  configureWalletCreated(
    callback: (subjectId: string, walletId: string) => Promise<void>,
  ) {
    this.onWalletCreated = callback;
  }

  protected override insert(data: Record<string, unknown>) {
    if (!this.onWalletCreated) return super.insert(data);
    return this.repository.inTransaction(async () => {
      const row = await super.insert(data);
      await this.onWalletCreated?.(row.subjectId, row.billingModuleWalletId);
      return row;
    });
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
    if (!this.onWalletCreated)
      return this.repository.ensureDefaultWallet(subjectId);
    return this.repository.inTransaction(async () => {
      const current = await this.repository.defaultWallet(subjectId);
      if (current) return current;
      const walletId = await this.repository.ensureDefaultWallet(subjectId);
      await this.onWalletCreated?.(subjectId, walletId);
      return walletId;
    });
  }
}
