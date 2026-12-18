import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { Table as Identity } from "@sps/rbac/models/identity/backend/repository/database";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as SubjectIdentity } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";
import { Table as SubjectWallet } from "@sps/rbac/relations/subjects-to-billing-module-wallets/backend/repository/database";
import {
  consistencyContext,
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { eq, inArray } from "drizzle-orm";
import { cleanAccount, cleanPurchase, cleanWallet } from "../browser-cleanup";

interface IRun {
  started: Date;
  guests: Set<string>;
  emails: Set<string>;
}

// Only visitors observed as guests in brand-new browser contexts are eligible.
// An unexpected existing account must never be treated as a test fixture.
export async function cleanVisitors({ started, guests, emails }: IRun) {
  const database = getDrizzle({});
  const subjects = configureSubjectRecordAccess(createAppAssembly());
  const orders: string[] = [];
  const accounts: string[] = [];
  await withConsistencyTransaction(database, async () => {
    const db = consistencyContext.getStore()?.database;
    if (!db) throw new Error("Missing browser cleanup transaction");
    const visitors = await db
      .select({ id: Subject.id, createdAt: Subject.createdAt })
      .from(Subject)
      .where(inArray(Subject.id, [...guests]));
    for (const { id, createdAt } of visitors) {
      const identities = await db
        .select({ id: Identity.id, email: Identity.email })
        .from(SubjectIdentity)
        .innerJoin(Identity, eq(SubjectIdentity.identityId, Identity.id))
        .where(eq(SubjectIdentity.subjectId, id));
      if (
        createdAt < started ||
        identities.length > 1 ||
        identities.some((row) => !row.email || !emails.has(row.email))
      ) {
        throw new Error(
          "Refusing to remove a visitor outside this browser run",
        );
      }
      const wallets = await db
        .select({ id: SubjectWallet.billingModuleWalletId })
        .from(SubjectWallet)
        .where(eq(SubjectWallet.subjectId, id));
      orders.push(...(await cleanPurchase(subjects, id)));
      accounts.push(...wallets.map((wallet) => wallet.id));
      for (const wallet of wallets) await cleanWallet(wallet.id);
      await cleanAccount(subjects, { id, identityId: identities[0]?.id });
    }
  });
  const leftovers = await Promise.all([
    database.$count(Subject, inArray(Subject.id, [...guests])),
    database.$count(Identity, inArray(Identity.email, [...emails])),
    database.$count(Order, inArray(Order.id, orders)),
    database.$count(Wallet, inArray(Wallet.id, accounts)),
  ]);
  if (leftovers.some((count) => count > 0)) {
    throw new Error(
      "Browser run left visitors, identities, orders or wallets in the database",
    );
  }
}
