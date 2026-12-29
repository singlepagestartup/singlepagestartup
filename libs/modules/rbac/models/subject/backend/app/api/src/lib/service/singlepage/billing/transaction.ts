import { createHash } from "node:crypto";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import type { AccountServices } from "../../startup/billing/accounts/access";
import { PersonalWallet } from "../../startup/billing/accounts/access/personal-wallet";

type Statement = Awaited<
  ReturnType<AccountServices["modules"]["billing"]["transaction"]["statement"]>
>;

export class TransactionAccess {
  constructor(protected readonly subject: AccountServices) {}
  protected get owners() {
    return this.subject.module.subjectsToBillingModuleTransactions;
  }

  protected async load(actorId: string, candidate?: string) {
    const links = await this.owners.entryLinks(actorId);
    const entries = links
      .filter((row) => row.variant === "entry")
      .map((row) => row.transactionId);
    const wallets = await new PersonalWallet(this.subject).read(actorId);
    const statement = await this.subject.modules.billing.transaction.statement(
      entries,
      wallets.map((link) => link.billingModuleWalletId),
      candidate,
    );
    return { links, statement };
  }

  async check(
    actorId: string,
    id: string,
    kind: "plan" | "recorded" | "fact" | "posted",
  ) {
    const { statement } = await this.load(
      actorId,
      kind === "posted" || kind === "fact" ? id : undefined,
    );
    statement.require(id, kind);
  }
}

export abstract class TransactionOperation extends TransactionAccess {
  protected read(actorId: string, input: { limit?: number; offset?: number }) {
    return withConsistencySnapshot(async () =>
      (await this.load(actorId)).statement.page(input),
    );
  }

  protected command(
    actorId: string,
    action: string,
    input: { key: string },
    owner: boolean,
    run: (statement: Statement) => Promise<string>,
    candidate?: string,
  ) {
    return this.subject.repository.withTransactionEntryLocks(
      [actorId, ...(candidate ? [candidate] : [])],
      async () => {
        const { links, statement } = await this.load(actorId, candidate);
        if (candidate) statement.require(candidate, "fact");
        // The schema fixes field order and rejects unknown fields before hashing.
        const hash = (value: unknown) =>
          createHash("sha256").update(JSON.stringify(value)).digest("hex");
        const prefix = hash([actorId, input.key]) + ":";
        const operationKey = prefix + hash([action, input]);
        const prior = links.find((row) => row.operationKey?.startsWith(prefix));
        if (prior) {
          if (prior.operationKey !== operationKey)
            throw new Error(
              "Conflict error. Transaction key already used with other terms",
            );
          return { transactionId: prior.transactionId };
        }
        const transactionId = await run(statement);
        await this.owners.recordEntryCommand(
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
