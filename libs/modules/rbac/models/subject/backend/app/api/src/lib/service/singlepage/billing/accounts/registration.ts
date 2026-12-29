import type { SubjectServiceDependencies } from "../../index";

export class RegistrationWallet {
  constructor(
    protected readonly subject: SubjectServiceDependencies<"repository">,
  ) {}

  async execute(subjectId: string) {
    const owners = this.subject.module.subjectsToBillingModuleWallets;
    return this.subject.repository.withWalletLocks(
      ["owner:" + subjectId],
      async () => {
        const existing = await owners.accessible(subjectId);
        if (existing.some((owner) => !owner.workPayout)) return;
        await owners.ensureDefaultWallet(subjectId);
      },
    );
  }
}
