import { randomUUID } from "node:crypto";
import type { IModel as IEcommerceModuleOrdersToFileStorageModuleFiles } from "@sps/ecommerce/relations/orders-to-file-storage-module-files/sdk/model";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { createService as createExecutionService } from "@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap";
import { createService as createExecutionMessagesService } from "@sps/rbac/relations/executions-to-social-module-messages/backend/app/api/src/lib/bootstrap";
import {
  createAppAssembly,
  type IRepository,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { cleanAccount, purgeFixtureRecord } from "./browser-cleanup";
import { eq } from "drizzle-orm";

/** These are disposable model and association records, without real work or money movement. */
export async function createAdminRelationsFixture(
  apiOrigin: string,
  purpose: "grants" | "files" | "references" | "widget",
) {
  if (
    !["127.0.0.1", "localhost"].includes(new URL(apiOrigin).hostname) ||
    !["127.0.0.1", "localhost"].includes(process.env.DATABASE_HOST ?? "")
  ) {
    throw new Error(
      "Admin relations fixtures require the local development API and database",
    );
  }
  const database = getDrizzle({});
  const assembly = createAppAssembly();
  const subjects = configureSubjectRecordAccess(assembly);
  const { ecommerce, billing, fileStorage, social } = subjects.modules;
  const executionService = createExecutionService(assembly);
  const executionMessages = createExecutionMessagesService(assembly);
  const {
    subjectsToEcommerceModuleStores: grants,
    subjectsToBillingModuleTransactions: subjectTransactions,
    subjectsToBillingModuleWallets: walletOwners,
    subjectsToFileStorageModuleFiles: fileOwners,
  } = subjects.module;
  const suffix = `bdd-relations-${randomUUID()}`;
  const removals: (() => Promise<void>)[] = [];
  const verify: (() => Promise<void>)[] = [];
  function own<T extends { id: string }>(
    service: { repository: IRepository },
    record: T,
  ): T {
    removals.unshift(() => purgeFixtureRecord(service, record.id));
    return record;
  }
  async function cleanup() {
    await withConsistencyTransaction(database, async () => {
      for (const remove of removals) await remove();
      for (const check of verify) await check();
    });
  }
  async function createSubject(name: string) {
    const account = await subjects.create({ data: { name } });
    removals.unshift(async () => {
      await cleanAccount(subjects, account);
      if (await subjects.findById({ id: account.id })) {
        throw new Error(`Test subject ${account.id} remains`);
      }
    });
    return account;
  }
  function by(column: string, value: string) {
    return {
      params: { filters: { and: [{ column, method: "eq" as const, value }] } },
    };
  }
  async function file(label: string) {
    const title = `${suffix}-${label}`;
    // References only. No upload or object in File Storage is needed by these forms.
    return own(
      fileStorage.file,
      await fileStorage.file.create({
        data: {
          file: `/bdd-fixture/${title}.png`,
          slug: title,
          adminTitle: title,
        },
      }),
    );
  }
  const records = await withConsistencyTransaction(database, async () => {
    if (purpose === "widget") {
      const service = subjects.modules.websiteBuilder.widget;
      const widget = own(
        service,
        await service.create({
          data: { adminTitle: suffix, slug: suffix, variant: "default" },
        }),
      );
      const { Table } = service.repository;
      return {
        widget,
        async storedWidget() {
          const [row] = await database
            .select({ id: Table.id, deletedAt: Table.deletedAt })
            .from(Table)
            .where(eq(Table.id, widget.id));
          return row;
        },
      };
    }
    if (purpose === "grants") {
      const subject = await createSubject(suffix);
      const customer = await createSubject(`${suffix}-customer`);
      async function store(index: number) {
        const title = `${suffix}-store-${index}`;
        return own(
          ecommerce.store,
          await ecommerce.store.create({
            data: {
              variant: "hidden",
              slug: title,
              adminTitle: title,
              title: { ru: title, en: title },
            },
          }),
        );
      }
      const firstStore = await store(1);
      const secondStore = await store(2);
      const thirdStore = await store(3);
      // Deleting the test stores also removes their assistant and any ordinary grant
      // created in the browser, including an interrupted create after the response.
      const grant = own(
        grants,
        await grants.create({
          data: {
            subjectId: subject.id,
            ecommerceModuleStoreId: firstStore.id,
            variant: "crm-worker",
          },
        }),
      );
      const secondGrant = own(
        grants,
        await grants.create({
          data: {
            subjectId: subject.id,
            ecommerceModuleStoreId: secondStore.id,
            variant: "default",
          },
        }),
      );
      const unrelated = own(
        grants,
        await grants.create({
          data: {
            subjectId: customer.id,
            ecommerceModuleStoreId: secondStore.id,
            variant: "default",
          },
        }),
      );
      const assistant = await grants.bindAssistant({
        subjectId: subject.id,
        customerSubjectId: customer.id,
        ecommerceModuleStoreId: firstStore.id,
      });
      verify.push(async () => {
        for (const account of [subject, customer]) {
          if ((await grants.find(by("subjectId", account.id))).length)
            throw new Error("Test Store grants remain");
        }
      });
      return {
        subject,
        customer,
        firstStore,
        secondStore,
        thirdStore,
        grant,
        secondGrant,
        unrelated,
        assistant,
      };
    }
    const order = own(
      ecommerce.order,
      await ecommerce.order.create({ data: { comment: suffix } }),
    );
    if (purpose === "files") {
      const firstFile = await file("first");
      const secondFile = await file("second");
      const protectedFile = await file("protected");
      const protectedLinks: IEcommerceModuleOrdersToFileStorageModuleFiles[] =
        [];
      for (const variant of [
        "receipt-private",
        "receipt-default",
        "result-original",
        "receipt-template",
      ]) {
        protectedLinks.push(
          own(
            ecommerce.ordersToFileStorageModuleFiles,
            await ecommerce.ordersToFileStorageModuleFiles.create({
              data: {
                orderId: order.id,
                fileStorageModuleFileId: protectedFile.id,
                variant,
              },
            }),
          ),
        );
      }
      verify.push(async () => {
        if (
          (
            await ecommerce.ordersToFileStorageModuleFiles.find(
              by("orderId", order.id),
            )
          ).length
        )
          throw new Error("Test order File links remain");
      });
      return { order, firstFile, secondFile, protectedFile, protectedLinks };
    }
    const subject = await createSubject(suffix);
    const product = own(
      ecommerce.product,
      await ecommerce.product.create({
        data: {
          variant: "hidden",
          slug: `${suffix}-product`,
          adminTitle: suffix,
          title: { ru: suffix, en: suffix },
        },
      }),
    );
    const line = own(
      ecommerce.ordersToProducts,
      await ecommerce.ordersToProducts.create({
        data: {
          orderId: order.id,
          productId: product.id,
        },
      }),
    );
    const ownedFile = await file("owned");
    const fileOwner = own(
      fileOwners,
      await fileOwners.create({
        data: {
          subjectId: subject.id,
          fileStorageModuleFileId: ownedFile.id,
          variant: "owner",
        },
      }),
    );
    const [currency] = await billing.currency.find({ params: { limit: 1 } });
    if (!currency) throw new Error("A demo billing currency is required");
    const sender = own(
      billing.wallet,
      await billing.wallet.create({ data: {} }),
    );
    const provider = own(
      billing.wallet,
      await billing.wallet.create({ data: {} }),
    );
    const walletOwner = own(
      walletOwners,
      await walletOwners.create({
        data: {
          subjectId: subject.id,
          billingModuleWalletId: provider.id,
          variant: "owner",
        },
      }),
    );
    async function transaction(
      kind: "reserve" | "allocation",
      state: "held" | "posted",
    ) {
      const row = own(
        billing.transaction,
        await billing.transaction.create({
          data: {
            purpose: suffix,
            kind,
            state,
            amount: "1",
          },
        }),
      );
      own(
        billing.transactionsToCurrencies,
        await billing.transactionsToCurrencies.create({
          data: {
            transactionId: row.id,
            currencyId: currency.id,
          },
        }),
      );
      return row;
    }
    const source = await transaction("allocation", "posted");
    const target = await transaction("reserve", "held");
    const peer = own(
      billing.transactionsToTransactions,
      await billing.transactionsToTransactions.create({
        data: {
          sourceTransactionId: source.id,
          targetTransactionId: target.id,
        },
      }),
    );
    const senderRole = own(
      billing.transactionsToWallets,
      await billing.transactionsToWallets.create({
        data: {
          transactionId: source.id,
          walletId: sender.id,
          variant: "sender",
        },
      }),
    );
    const providerRole = own(
      billing.transactionsToWallets,
      await billing.transactionsToWallets.create({
        data: {
          transactionId: source.id,
          walletId: provider.id,
          variant: "provider",
        },
      }),
    );
    const subjectTransaction = own(
      subjectTransactions,
      await subjectTransactions.create({
        data: {
          subjectId: subject.id,
          transactionId: source.id,
          variant: "settlement-provider",
        },
      }),
    );
    const charge = own(
      ecommerce.ordersToProductsToBillingModuleTransactions,
      await ecommerce.ordersToProductsToBillingModuleTransactions.create({
        data: {
          ordersToProductsId: line.id,
          billingModuleTransactionId: source.id,
        },
      }),
    );
    const message = own(
      social.message,
      await social.message.create({ data: { title: suffix } }),
    );
    const execution = own(
      executionService,
      await executionService.create({
        data: {
          assignmentRevision: 1,
          capability: "text",
          currencyId: currency.id,
          provider: "openrouter",
          providerMode: "server",
          externalAccount: suffix,
          model: "bdd-fixture-model",
          terms: {
            maxInputTokens: 1,
            maxOutputTokens: 1,
            inputUsdPerMillion: "0",
            outputUsdPerMillion: "0",
            workMultiplier: "1",
            version: suffix,
          },
          maximum: "0",
          state: "failed",
        },
      }),
    );
    const executionLink = own(
      executionMessages,
      await executionMessages.create({
        data: {
          executionId: execution.id,
          socialModuleMessageId: message.id,
          variant: "input",
        },
      }),
    );
    return {
      subject,
      order,
      product,
      line,
      charge,
      ownedFile,
      fileOwner,
      walletOwner,
      sender,
      provider,
      source,
      target,
      peer,
      senderRole,
      providerRole,
      subjectTransaction,
      message,
      execution,
      executionLink,
    };
  });
  return { ...records, cleanup };
}
