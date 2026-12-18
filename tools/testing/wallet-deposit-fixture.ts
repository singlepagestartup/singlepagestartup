import { randomUUID } from "node:crypto";
import { signJwt } from "@sps/backend-utils";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { Table as PaymentIntent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database";
import { Table as InvoiceTransaction } from "@sps/billing/relations/invoices-to-transactions/backend/repository/database";
import { Table as IntentInvoice } from "@sps/billing/relations/payment-intents-to-invoices/backend/repository/database";
import { Table as TransactionWallet } from "@sps/billing/relations/transactions-to-wallets/backend/repository/database";
import { Table as WalletBalance } from "@sps/billing/relations/wallets-to-currencies/backend/repository/database";
import { Table as Channel } from "@sps/broadcast/models/channel/backend/repository/database";
import { Table as Message } from "@sps/broadcast/models/message/backend/repository/database";
import { Table as ChannelMessage } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as DepositWallet } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-billing-module-wallets/backend/repository/database";
import { Table as OrderIntent } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import { Table as OrderTransaction } from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/repository/database";
import { Table as OrderFile } from "@sps/ecommerce/relations/orders-to-file-storage-module-files/backend/repository/database";
import { Table as OrderLineTransaction } from "@sps/ecommerce/relations/orders-to-products-to-billing-module-transactions/backend/repository/database";
import { Table as OrderLine } from "@sps/ecommerce/relations/orders-to-products/backend/repository/database";
import { Table as StoreWallet } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database";
import { Table as File } from "@sps/file-storage/models/file/backend/repository/database";
import { Table as Notification } from "@sps/notification/models/notification/backend/repository/database";
import { Table as Action } from "@sps/rbac/models/action/backend/repository/database";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { Table as SubjectAction } from "@sps/rbac/relations/subjects-to-actions/backend/repository/database";
import { Table as SubjectWallet } from "@sps/rbac/relations/subjects-to-billing-module-wallets/backend/repository/database";
import { Table as SubjectOrder } from "@sps/rbac/relations/subjects-to-ecommerce-module-orders/backend/repository/database";
import {
  consistencyContext,
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { API_SERVICE_URL, RBAC_JWT_SECRET } from "@sps/shared-utils";
import { and, eq, inArray, notInArray, or, sql } from "drizzle-orm";

type SubjectService = ReturnType<typeof configureSubjectRecordAccess>;

interface IFixtureAccount {
  id: string;
  identityId: string;
}

function by(column: string, value: string) {
  return {
    params: { filters: { and: [{ column, method: "eq" as const, value }] } },
  };
}

async function makeAccount(
  subjects: SubjectService,
  email: string,
  roleId: string,
): Promise<IFixtureAccount> {
  const account = await subjects.create({ data: { name: email } });
  const { identity, subjectsToIdentities, subjectsToRoles } = subjects.module;
  const credentials = await identity.preparePasswordRegistration({
    password: randomUUID(),
  });
  const created = await identity.createVerifiedPasswordIdentity({
    email,
    ...credentials,
  });
  await subjectsToIdentities.create({
    data: { subjectId: account.id, identityId: created.id },
  });
  await subjectsToRoles.create({ data: { subjectId: account.id, roleId } });
  return { id: account.id, identityId: created.id };
}

async function cleanAccount(
  subjects: SubjectService,
  account: IFixtureAccount,
) {
  const { role, identity } = subjects.module;
  const { permission, rolesToPermissions } = role.module;
  for (const slug of [
    `subject-${account.id}`,
    `subject-${account.id}-profiles-owner`,
  ]) {
    for (const grant of await role.find(by("slug", slug))) {
      const links = await rolesToPermissions.find(by("roleId", grant.id));
      await role.delete({ id: grant.id });
      for (const { permissionId } of links) {
        const row = await permission.findById({ id: permissionId });
        const remaining = await rolesToPermissions.find(
          by("permissionId", permissionId),
        );
        if (row?.path.includes(account.id) && !remaining.length) {
          await permission.delete({ id: permissionId });
        }
      }
    }
  }
  const { profile } = subjects.modules.social;
  for (const row of await profile.find(by("slug", `subject-${account.id}`))) {
    await profile.delete({ id: row.id });
  }
  if (await subjects.findById({ id: account.id })) {
    await subjects.delete({ id: account.id });
  }
  if (await identity.findById({ id: account.identityId })) {
    await identity.delete({ id: account.identityId });
  }
}

async function cleanPurchase(
  subjects: SubjectService,
  buyerId: string,
  walletId: string,
) {
  // The commerce services retain completed purchases and posted transactions.
  const database = consistencyContext.getStore()?.database;
  if (!database) {
    throw new Error("Wallet deposit fixture cleanup requires a transaction");
  }

  const owned = await database
    .select({ id: SubjectOrder.ecommerceModuleOrderId })
    .from(SubjectOrder)
    .where(eq(SubjectOrder.subjectId, buyerId));
  const orderIds = owned.map(({ id }) => id);
  const actions = database
    .select({ id: SubjectAction.actionId })
    .from(SubjectAction)
    .where(eq(SubjectAction.subjectId, buyerId));

  await database.delete(Action).where(inArray(Action.id, actions));
  if (orderIds.length) {
    const receipts = await database
      .select({ id: File.id, variant: File.variant })
      .from(OrderFile)
      .innerJoin(File, eq(File.id, OrderFile.fileStorageModuleFileId))
      .where(
        and(
          inArray(OrderFile.orderId, orderIds),
          eq(OrderFile.variant, "receipt-private"),
          inArray(
            File.adminTitle,
            orderIds.map((id) => `receipt-${id}.png`),
          ),
          notInArray(
            File.id,
            database
              .select({ id: OrderFile.fileStorageModuleFileId })
              .from(OrderFile)
              .where(notInArray(OrderFile.orderId, orderIds)),
          ),
        ),
      );
    const intents = await database
      .select({
        allocationId: OrderIntent.id,
        id: OrderIntent.billingModulePaymentIntentId,
      })
      .from(OrderIntent)
      .where(inArray(OrderIntent.orderId, orderIds));
    const intentIds = intents.map(({ id }) => id);
    const invoices = await database
      .select({ id: IntentInvoice.invoiceId })
      .from(IntentInvoice)
      .where(inArray(IntentInvoice.paymentIntentId, intentIds));
    const invoiceIds = invoices.map(({ id }) => id);
    const payments = await database
      .select({ id: InvoiceTransaction.transactionId })
      .from(InvoiceTransaction)
      .where(inArray(InvoiceTransaction.invoiceId, invoiceIds));
    const notifications = await database
      .select({ id: Notification.id })
      .from(Notification)
      .where(
        inArray(
          sql<string>`${Notification.data}->'ecommerce'->'order'->>'id'`,
          orderIds,
        ),
      );
    const notificationIds = notifications.map(({ id }) => id);
    const effectKeys = orderIds.flatMap((id) => [
      `receipt:${id}`,
      `notification:${id}`,
    ]);
    const jobs = database
      .select({ id: ChannelMessage.messageId })
      .from(ChannelMessage)
      .innerJoin(Channel, eq(Channel.id, ChannelMessage.channelId))
      .where(
        or(
          and(
            eq(Channel.slug, "notification-delivery"),
            inArray(ChannelMessage.deliveryKey, notificationIds),
          ),
          and(
            eq(Channel.slug, "ecommerce-order-payment-effects"),
            inArray(ChannelMessage.deliveryKey, effectKeys),
          ),
        ),
      );

    await database.delete(Message).where(inArray(Message.id, jobs));
    await database
      .delete(Notification)
      .where(inArray(Notification.id, notificationIds));
    await database
      .delete(OrderTransaction)
      .where(inArray(OrderTransaction.orderId, orderIds));
    const lines = database
      .select({ id: OrderLine.id })
      .from(OrderLine)
      .where(inArray(OrderLine.orderId, orderIds));
    await database
      .delete(OrderLineTransaction)
      .where(inArray(OrderLineTransaction.ordersToProductsId, lines));
    await database.delete(DepositWallet).where(
      inArray(
        DepositWallet.orderPaymentAllocationId,
        intents.map(({ allocationId }) => allocationId),
      ),
    );
    await database
      .delete(OrderIntent)
      .where(inArray(OrderIntent.orderId, orderIds));
    await database.delete(Order).where(inArray(Order.id, orderIds));
    await database
      .delete(PaymentIntent)
      .where(inArray(PaymentIntent.id, intentIds));
    await database.delete(Invoice).where(inArray(Invoice.id, invoiceIds));
    await database.delete(Transaction).where(
      inArray(
        Transaction.id,
        payments.map(({ id }) => id),
      ),
    );
    for (const receipt of receipts) {
      await subjects.modules.fileStorage.file.privateContent.delete(receipt);
    }
  }
  await cleanWallet(walletId);
}

async function cleanWallet(walletId: string) {
  const database = consistencyContext.getStore()?.database;
  if (!database) throw new Error("Missing wallet cleanup transaction");
  const transactions = database
    .select({ id: TransactionWallet.transactionId })
    .from(TransactionWallet)
    .where(eq(TransactionWallet.walletId, walletId));
  await database
    .delete(Transaction)
    .where(inArray(Transaction.id, transactions));
  await database
    .delete(WalletBalance)
    .where(eq(WalletBalance.walletId, walletId));
  await database.delete(StoreWallet).where(eq(StoreWallet.walletId, walletId));
  await database
    .delete(SubjectWallet)
    .where(eq(SubjectWallet.billingModuleWalletId, walletId));
  await database.delete(Wallet).where(eq(Wallet.id, walletId));
}

export async function createDepositFixture() {
  const api = new URL(API_SERVICE_URL);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(api.hostname)) {
    throw new Error("Wallet deposit fixtures require a local API");
  }
  const signingSecret = RBAC_JWT_SECRET;
  if (!signingSecret) {
    throw new Error("Wallet deposit fixtures require RBAC_JWT_SECRET");
  }

  const database = getDrizzle({});
  const subjects = configureSubjectRecordAccess(createAppAssembly());
  const { billing, ecommerce } = subjects.modules;
  const suffix = randomUUID();
  const buyerEmail = `deposit-buyer-${suffix}@example.test`;
  const adminEmail = `deposit-admin-${suffix}@example.test`;
  const walletTitle = "Тестовый рублёвый кошелёк";
  const storeTitle = "Демо-банк обложек";
  const { buyer, admin, buyerJwt, walletId, otherWalletId } =
    await withConsistencyTransaction(database, async () => {
      const [currency] = await billing.currency.find(by("slug", "rub"));
      const stores = await ecommerce.store.find({});
      const [bank, duplicate] = stores.filter(
        (row) => row.title?.ru === storeTitle,
      );
      const [userRole] = await subjects.module.role.find(by("slug", "user"));
      const [adminRole] = await subjects.module.role.find(by("slug", "admin"));
      if (!currency || !bank || duplicate || !userRole || !adminRole) {
        throw new Error(
          "The demo bank, RUB currency and account roles are required",
        );
      }
      const offers = await ecommerce.storesToProducts.find(
        by("storeId", bank.id),
      );
      let hasDeposit = false;
      for (const offer of offers.filter((row) => row.settings?.walletDeposit)) {
        const quote = await ecommerce.storesToProducts.quote({
          offerId: offer.id,
          quantity: 100,
          currencyId: currency.id,
        });
        if (quote.walletDeposit && quote.amount !== null) {
          hasDeposit = true;
          break;
        }
      }
      if (!hasDeposit) {
        throw new Error("The demo bank has no RUB deposit offer");
      }

      const buyer = await makeAccount(subjects, buyerEmail, userRole.id);
      const admin = await makeAccount(subjects, adminEmail, adminRole.id);
      await subjects.socialModuleProfileOwnershipEnsure({
        subjectId: buyer.id,
      });
      const buyerJwt = await signJwt(
        { subjectId: buyer.id, type: "access", lifetimeInSeconds: 1800 },
        signingSecret,
      );
      async function createWallet(title: string) {
        const wallet = await subjects.walletAccounts.execute(
          buyer.id,
          buyerJwt,
          {
            operation: "create",
            title,
            mode: "single",
            currencyIds: [currency.id],
          },
        );
        if (!wallet || !("id" in wallet) || typeof wallet.id !== "string") {
          throw new Error("The buyer's RUB wallet was not created");
        }
        await subjects.walletAccounts.execute(buyer.id, buyerJwt, {
          operation: "assign",
          role: "servicing",
          walletId: wallet.id,
          storeId: bank.id,
        });
        return wallet.id;
      }
      const otherWalletId = await createWallet("Запасной кошелёк");
      const walletId = await createWallet(walletTitle);
      return {
        buyer,
        admin,
        buyerJwt,
        walletId,
        otherWalletId,
      };
    });

  return {
    otherWalletId,
    buyerEmail,
    buyerJwt,
    adminEmail,
    walletId,
    walletTitle,
    storeTitle,
    async cleanup() {
      await withConsistencyTransaction(database, async () => {
        await cleanPurchase(subjects, buyer.id, walletId);
        await cleanWallet(otherWalletId);
        await cleanAccount(subjects, buyer);
        await cleanAccount(subjects, admin);
      });
    },
  };
}
