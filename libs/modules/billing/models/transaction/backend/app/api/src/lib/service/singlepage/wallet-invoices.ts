import Decimal from "decimal.js";
import type { Service as Transactions } from "./index";
import type { Service as PaymentIntents } from "@sps/billing/models/payment-intent/backend/app/api/src/lib/service";
import type { Service as Invoices } from "@sps/billing/models/invoice/backend/app/api/src/lib/service";
import type { Service as InvoiceTransactions } from "@sps/billing/relations/invoices-to-transactions/backend/app/api/src/lib/service";
import type { ITransactionReceipt } from "@sps/billing/models/transaction/sdk/model";

const Money = Decimal.clone({ precision: 96 });

export interface IWalletCheckout {
  invoiceId: string;
  paymentIntentId: string;
  amount: string;
}

type WalletReceipt = Pick<ITransactionReceipt, "id" | "currencyId" | "amount">;

export class WalletInvoices {
  constructor(
    private readonly transactions: Transactions,
    private readonly invoices: Invoices,
    private readonly links: InvoiceTransactions,
    private readonly recordWalletPayment: PaymentIntents["recordWalletPayment"],
  ) {}

  private async checkDeposit(invoiceId: string, receipt: WalletReceipt) {
    await this.invoices.lockForSettlement(invoiceId);
    const invoice = await this.invoices.findById({ id: invoiceId });
    const payment = await this.links.payment(invoiceId);
    const source =
      payment &&
      (await this.transactions.findByIdReceipt({ id: payment.transactionId }));
    if (
      invoice?.status !== "paid" ||
      !source ||
      source.kind !== "payment" ||
      source.currencyId !== receipt.currencyId
    ) {
      throw new Error(
        "Conflict error. Deposit differs from its confirmed invoice",
      );
    }
    const credited = await this.links.creditedAmount(invoiceId);
    if (new Money(credited).plus(receipt.amount).gt(source.amount)) {
      throw new Error(
        "Conflict error. Wallet credits exceed the confirmed invoice",
      );
    }
  }

  async attachWallet(
    receipt: WalletReceipt,
    existing?: { invoiceId: string } | IWalletCheckout,
  ) {
    const checkout =
      existing && "paymentIntentId" in existing ? existing : undefined;
    const variant = existing && !checkout ? "wallet-deposit" : "payment";
    const payments = await this.links.find({
      params: {
        filters: {
          and: [{ column: "transactionId", method: "eq", value: receipt.id }],
        },
      },
    });
    if (payments.length) {
      if (
        payments.length !== 1 ||
        payments[0].variant !== variant ||
        (existing && existing.invoiceId !== payments[0].invoiceId)
      ) {
        throw new Error(
          "Conflict error. Wallet transaction belongs to a different invoice",
        );
      }
      if (checkout) {
        await this.recordWalletPayment({
          transactionId: receipt.id,
          amount: receipt.amount,
          currencyId: receipt.currencyId,
          checkout,
        });
      }
      return;
    }
    let invoiceId: string;
    if (existing && !checkout) {
      invoiceId = existing.invoiceId;
      await this.checkDeposit(invoiceId, receipt);
    } else {
      const prior = await this.invoices.find({
        params: {
          filters: {
            and: [
              { column: "provider", method: "eq", value: "wallet" },
              { column: "providerId", method: "eq", value: receipt.id },
              { column: "status", method: "eq", value: "paid" },
            ],
          },
        },
      });
      if (
        prior.length > 1 ||
        (prior.length && checkout && prior[0].id !== checkout.invoiceId)
      ) {
        throw new Error(
          "Conflict error. Wallet transaction belongs to a different invoice",
        );
      }
      invoiceId = await this.recordWalletPayment({
        transactionId: receipt.id,
        currencyId: receipt.currencyId,
        amount: receipt.amount,
        paidInvoiceId: prior[0]?.id,
        checkout,
      });
      if (await this.links.payment(invoiceId)) {
        throw new Error(
          "Conflict error. Invoice already has a payment transaction",
        );
      }
    }
    await this.links.create({
      data: { invoiceId, transactionId: receipt.id, variant },
    });
  }
}
