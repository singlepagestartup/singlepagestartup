import { criteria } from "../../../ecommerce/customer-work/utils";
import { type AccountServices } from "../../../../startup/billing/accounts/access";

export abstract class WalletOrder {
  constructor(protected readonly subject: AccountServices) {}
  protected get ecommerce() {
    return this.subject.modules.ecommerce;
  }

  protected async subscriptionTerms(orderId: string, interval?: string) {
    if (!interval) {
      return {};
    }
    const order = await this.ecommerce.order.findById({ id: orderId });
    return {
      interval,
      startsWalletSubscription: Boolean(
        order && !order.subscriptionSourceOrderId,
      ),
    };
  }

  protected previewRow(
    q: Awaited<
      ReturnType<
        AccountServices["modules"]["ecommerce"]["order"]["walletSettlement"]["preview"]
      >
    >,
  ) {
    return {
      walletId: q.payerWalletId,
      totalDebit: q.debit,
      netCredit: q.credit,
      fees: q.charges.map(
        ({
          amount,
          currencyId,
          payer,
          recipientWalletId,
          formula,
          quantity,
          refundable,
          recipientStoreId,
          offerId,
        }) => ({
          amount,
          currencyId,
          payer,
          recipientWalletId,
          formula,
          quantity,
          refundable,
          recipientStoreId,
          offerId,
        }),
      ),
    };
  }
  protected async workReceipts(
    storeId: string,
    orderId: string,
    candidateId?: string,
  ) {
    const [tasks, work, allocations] = await Promise.all([
      this.subject.modules.ecommerce.ordersToCrmModuleTasks.find(
        criteria({ orderId }),
      ),
      this.ecommerce.order.work.findByOrder(orderId),
      this.ecommerce.ordersToBillingModuleTransactions.findAllocations({
        orderId,
        variants: ["work-expense"],
      }),
    ]);
    const taskIds = new Set(tasks.map((task) => task.taskId));
    if (work?.storeId === storeId) taskIds.add(work.taskId);
    const receipts = this.subject.module.subjectsToBillingModuleTransactions;
    const allocated = new Set(allocations.map((row) => row.transactionId));
    const [taskReceipts, funded] = await Promise.all([
      receipts.forTasks(storeId, [...taskIds]),
      receipts.byTransactionIds(
        storeId,
        candidateId ? [...allocated, candidateId] : [...allocated],
      ),
    ]);
    return [
      ...taskReceipts,
      ...funded.filter(
        (row) => allocated.has(row.id) || row.workFunding?.orderId === orderId,
      ),
    ];
  }

  protected get settlement() {
    return this.ecommerce.order.walletSettlement;
  }
}
