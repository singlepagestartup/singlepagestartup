import { createHash } from "node:crypto";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import type { AccountServices } from "../../startup/billing/accounts/access";
import { PersonalWallet } from "../../startup/billing/accounts/access/personal-wallet";

type Book = Awaited<
  ReturnType<AccountServices["modules"]["billing"]["transaction"]["journal"]>
>;

export class JournalAccess {
  constructor(protected readonly subject: AccountServices) {}
  protected get owners() {
    return this.subject.module.subjectsToBillingModuleTransactions;
  }

  protected async load(actorId: string, candidate?: string) {
    const grants = await this.owners.journalLinks(actorId);
    const entries = grants
      .filter((row) => row.variant === "journal")
      .map((row) => row.transactionId);
    const wallets = await new PersonalWallet(this.subject).read(actorId);
    const book = await this.subject.modules.billing.transaction.journal(
      entries,
      wallets.map((link) => link.billingModuleWalletId),
      candidate,
    );
    return { grants, book };
  }

  async check(
    actorId: string,
    id: string,
    kind: "plan" | "recorded" | "fact" | "posted",
  ) {
    const { book } = await this.load(
      actorId,
      kind === "posted" || kind === "fact" ? id : undefined,
    );
    book.require(id, kind);
  }
}

export abstract class JournalOperation extends JournalAccess {
  protected read(actorId: string, input: { limit?: number; offset?: number }) {
    return withConsistencySnapshot(async () =>
      (await this.load(actorId)).book.page(input),
    );
  }

  protected command(
    actorId: string,
    action: string,
    input: { key: string },
    owner: boolean,
    run: (book: Book) => Promise<string>,
    candidate?: string,
  ) {
    return this.subject.repository.withJournalLocks(
      [actorId, ...(candidate ? [candidate] : [])],
      async () => {
        const { grants, book } = await this.load(actorId, candidate);
        if (candidate) book.require(candidate, "fact");
        // The schema fixes field order and rejects unknown fields before hashing.
        const hash = (value: unknown) =>
          createHash("sha256").update(JSON.stringify(value)).digest("hex");
        const prefix = hash([actorId, input.key]) + ":";
        const operationKey = prefix + hash([action, input]);
        const prior = grants.find((row) =>
          row.operationKey?.startsWith(prefix),
        );
        if (prior) {
          if (prior.operationKey !== operationKey)
            throw new Error(
              "Conflict error. Journal key already used with other terms",
            );
          return { transactionId: prior.transactionId };
        }
        const transactionId = await run(book);
        await this.owners.recordJournalCommand(
          actorId,
          transactionId,
          operationKey,
          owner,
        );
        return { transactionId };
      },
    );
  }
}
