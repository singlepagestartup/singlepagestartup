import type { SubjectServiceDependencies } from "../../index";

export class RegistrationWallet {
  constructor(
    protected readonly subject: SubjectServiceDependencies<
      | "repository"
      | "billingModuleWalletCreate"
      | "billingModuleWalletIdServicingStart"
    >,
  ) {}

  protected async initialCurrencies() {
    const currencies = await this.subject.modules.billing.currency.find();
    return currencies
      .filter(
        (row) => row.isDefault || ["rub", "usd", "eur"].includes(row.slug),
      )
      .map((row) => row.id);
  }

  private async open(actorId: string, title: string) {
    const currencyIds = await this.initialCurrencies();
    // Initial installation can register the administrator before currencies exist.
    if (!currencyIds.length)
      return this.subject.module.subjectsToBillingModuleWallets.ensureDefaultWallet(
        actorId,
      );
    const wallet = await this.subject.billingModuleWalletCreate.execute(
      actorId,
      {
        title,
        currencyIds,
      },
    );
    return wallet.id;
  }

  async execute(subjectId: string) {
    const owners = this.subject.module.subjectsToBillingModuleWallets;
    return this.subject.repository.withWalletLocks(
      ["owner:" + subjectId],
      async () => {
        const existing = await owners.accessible(subjectId);
        if (
          existing.some(
            (owner) => !owner.workPayout || owner.variant === "default",
          )
        )
          return;
        const walletId = await this.open(subjectId, "Основной счёт");
        const banks =
          await this.subject.modules.ecommerce.storesToProducts.bank.servicingStoreIds();
        if (banks.length === 1) {
          await this.subject.billingModuleWalletIdServicingStart.execute(
            subjectId,
            { bankId: banks[0], walletId },
          );
        }
      },
    );
  }

  // The caller holds the employee's owner lock, including during legacy setup.
  async openPayout(agentId: string, bankStoreId?: string) {
    const owners = this.subject.module.subjectsToBillingModuleWallets;
    const walletId = await this.open(agentId, "Счёт сотрудника");
    const owner = await owners.forWallet(walletId);
    if (!owner || owner.subjectId !== agentId)
      throw new Error("Conflict error. Employee account ownership changed");
    await owners.update({ id: owner.id, data: { workPayout: true } });
    if (bankStoreId) {
      await this.subject.modules.ecommerce.storesToBillingModuleWallets.assign({
        storeId: bankStoreId,
        role: "servicing",
        walletId,
      });
    }
    return walletId;
  }
}
