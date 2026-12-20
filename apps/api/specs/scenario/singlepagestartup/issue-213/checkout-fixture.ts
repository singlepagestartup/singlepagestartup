import { eq, inArray, like, or, sql } from "drizzle-orm";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { Table as PaymentIntent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as InvoiceTransaction } from "@sps/billing/relations/invoices-to-transactions/backend/repository/database";
import { Table as IntentInvoice } from "@sps/billing/relations/payment-intents-to-invoices/backend/repository/database";
import { Table as Message } from "@sps/broadcast/models/message/backend/repository/database";
import { Table as ChannelMessage } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as Product } from "@sps/ecommerce/models/product/backend/repository/database";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database";
import { Table as OrderFile } from "@sps/ecommerce/relations/orders-to-file-storage-module-files/backend/repository/database";
import { Table as OrderIntent } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import { Table as Action } from "@sps/rbac/models/action/backend/repository/database";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as SubjectAction } from "@sps/rbac/relations/subjects-to-actions/backend/repository/database";
import { Table as SubjectOrder } from "@sps/rbac/relations/subjects-to-ecommerce-module-orders/backend/repository/database";
import { Table as Notification } from "@sps/notification/models/notification/backend/repository/database";
import { cleanScenarioRecords } from "../../test-utils/cleanup";
import { createCartScenarioFixtures } from "../issue-152/test-utils/fixtures";
import { anonymousSubject, ok } from "./api";

export async function orderIds(subjectId: string) {
  const rows = await getDrizzle({})
    .select({ id: SubjectOrder.ecommerceModuleOrderId })
    .from(SubjectOrder)
    .where(eq(SubjectOrder.subjectId, subjectId));
  return rows.map(({ id }) => id);
}

async function cleanupOrders(primary: URL, subjectId: string) {
  const ids = await orderIds(subjectId);
  const database = getDrizzle({});
  const actions = database
    .select({ id: SubjectAction.actionId })
    .from(SubjectAction)
    .where(eq(SubjectAction.subjectId, subjectId));
  await database.delete(Action).where(inArray(Action.id, actions));
  if (!ids.length) {
    return;
  }
  const files = await database
    .select()
    .from(OrderFile)
    .where(inArray(OrderFile.orderId, ids));
  const intents = await database
    .select({ id: OrderIntent.billingModulePaymentIntentId })
    .from(OrderIntent)
    .where(inArray(OrderIntent.orderId, ids));
  const intentIds = intents.map(({ id }) => id);
  const invoices = intentIds.length
    ? await database
        .select({ id: IntentInvoice.invoiceId })
        .from(IntentInvoice)
        .where(inArray(IntentInvoice.paymentIntentId, intentIds))
    : [];
  const invoiceIds = invoices.map(({ id }) => id);
  const transactions = invoiceIds.length
    ? await database
        .select({ id: InvoiceTransaction.transactionId })
        .from(InvoiceTransaction)
        .where(inArray(InvoiceTransaction.invoiceId, invoiceIds))
    : [];
  const transactionIds = transactions.map(({ id }) => id);
  await database.transaction(async (tx) => {
    const notifications = await tx
      .select({ id: Notification.id })
      .from(Notification)
      .where(
        inArray(
          sql<string>`${Notification.data}->'ecommerce'->'order'->>'id'`,
          ids,
        ),
      );
    const notificationIds = notifications.map(({ id }) => id);
    if (notificationIds.length) {
      const deliveryJobs = tx
        .select({ id: ChannelMessage.messageId })
        .from(ChannelMessage)
        .where(inArray(ChannelMessage.deliveryKey, notificationIds));
      await tx.delete(Message).where(inArray(Message.id, deliveryJobs));
      await tx
        .delete(Notification)
        .where(inArray(Notification.id, notificationIds));
    }
    // Cleanup is scoped to the disposable subject. The normal route preserves recorded purchases.
    await tx
      .delete(Message)
      .where(or(...ids.map((id) => like(Message.payload, `%${id}%`))));
    await tx.delete(Order).where(inArray(Order.id, ids));
    if (intentIds.length) {
      await tx
        .delete(PaymentIntent)
        .where(inArray(PaymentIntent.id, intentIds));
    }
    if (invoiceIds.length) {
      await tx.delete(Invoice).where(inArray(Invoice.id, invoiceIds));
    }
    if (transactionIds.length) {
      await tx
        .delete(Transaction)
        .where(inArray(Transaction.id, transactionIds));
    }
  });
  for (const file of files) {
    if (file.variant === "receipt-private") {
      await ok(primary, {
        method: "DELETE",
        path: `/api/file-storage/files/${file.fileStorageModuleFileId}`,
        operator: true,
      });
    }
  }
  const remaining = await Promise.all([
    database.$count(Order, inArray(Order.id, ids)),
    database.$count(PaymentIntent, inArray(PaymentIntent.id, intentIds)),
    database.$count(Invoice, inArray(Invoice.id, invoiceIds)),
    database.$count(Transaction, inArray(Transaction.id, transactionIds)),
  ]);
  if (remaining.some(Boolean))
    throw new Error("Checkout orders or billing records are still present");
}

export async function createCheckoutFixture(primary: URL, unitPrice?: number) {
  const buyer = await anonymousSubject(primary);
  const tasks: Array<() => Promise<unknown>> = [
    () => cleanupOrders(primary, buyer.id),
    () =>
      ok(primary, {
        method: "DELETE",
        path: `/api/rbac/subjects/${buyer.id}`,
        operator: true,
      }),
  ];
  try {
    const product = await createCartScenarioFixtures(unitPrice);
    tasks.push(product.cleanup);
    tasks.push(async () => {
      const db = getDrizzle({});
      const remaining = await Promise.all([
        db.$count(Subject, eq(Subject.id, buyer.id)),
        db.$count(Currency, eq(Currency.id, product.currencyId)),
        db.$count(Store, eq(Store.id, product.storeId)),
        db.$count(Product, eq(Product.id, product.productId)),
      ]);
      if (remaining.some(Boolean))
        throw new Error("Checkout buyer or product fixture is still present");
    });
    return { buyer, product, cleanup: () => cleanScenarioRecords(tasks) };
  } catch (error) {
    await cleanScenarioRecords(tasks);
    throw error;
  }
}
