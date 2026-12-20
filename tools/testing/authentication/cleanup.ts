import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database";
import { Table as Article } from "@sps/blog/models/article/backend/repository/database";
import { Table as FileRecord } from "@sps/file-storage/models/file/backend/repository/database";
import { privatePublicationFileVariant } from "@sps/file-storage/models/file/sdk/model";
import { Table as SubjectFile } from "@sps/rbac/relations/subjects-to-file-storage-module-files/backend/repository/database";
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
import { and, eq, inArray } from "drizzle-orm";
import { cleanAccount, cleanPurchase, cleanWallet } from "../browser-cleanup";

import { cleanConsultations } from "./consultation-cleanup";

interface IRun {
  consultations?: boolean;
  started: Date;
  guests: Set<string>;
  emails: Set<string>;
}

// Only visitors observed as guests in brand-new browser contexts are eligible.
// An unexpected existing account must never be treated as a test fixture.
export async function cleanVisitors({
  started,
  guests,
  emails,
  consultations,
}: IRun) {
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
      if (consultations) await cleanConsultations(id, started);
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

// A failed upload can leave the introduction published. Deleting a publication
// revokes access but deliberately retains the original attachment.
export async function cleanPublication(
  subjectId: string,
  title: string,
  name: string,
) {
  const database = getDrizzle({});
  const subjects = configureSubjectRecordAccess(createAppAssembly());
  const publications = subjects.authorPublications;
  const { profiles } = await publications.workspace({ subjectId });
  for (const { id: profileId } of profiles) {
    const scope = { subjectId, profileId };
    const { articles } = await publications.workspace(scope);
    for (const article of articles) {
      if (article.title.ru === title) {
        await publications.delete({ ...scope, articleId: article.id });
      }
    }
  }
  const files = await database
    .select({ id: FileRecord.id, variant: FileRecord.variant })
    .from(SubjectFile)
    .innerJoin(
      FileRecord,
      eq(SubjectFile.fileStorageModuleFileId, FileRecord.id),
    )
    .where(
      and(
        eq(SubjectFile.subjectId, subjectId),
        eq(FileRecord.adminTitle, name),
        eq(FileRecord.variant, privatePublicationFileVariant),
      ),
    );
  for (const file of files)
    await subjects.modules.fileStorage.file.privateContent.delete(file);
  if (
    (await database.$count(Article, eq(Article.adminTitle, title))) ||
    (await database.$count(FileRecord, eq(FileRecord.adminTitle, name)))
  ) {
    throw new Error(
      "The browser run left a publication or its attachment behind",
    );
  }
}
