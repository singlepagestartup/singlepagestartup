import {
  paykeeperAmountInMinorUnits,
  providerMinorUnits,
  type IVerifiedPaykeeperWebhook,
} from "@sps/backend-utils";
import type { Service as PaymentIntentService } from "./index";
import type { IPayKeeperInvoiceData } from "./paykeeper";

export interface IExecuteProps {
  event: IVerifiedPaykeeperWebhook;
  invoiceId: string;
  providerId: string;
  recoverProviderId?: true;
  providerInvoice: IPayKeeperInvoiceData;
}

export class Service {
  constructor(
    private readonly payments: Pick<PaymentIntentService, "settlePayment">,
  ) {}

  async execute(props: IExecuteProps): Promise<void> {
    const { event, providerInvoice } = props;
    await this.payments.settlePayment({
      invoiceId: props.invoiceId,
      provider: "paykeeper",
      ...(props.recoverProviderId
        ? { settledProviderId: props.providerId }
        : { providerId: props.providerId }),
      paymentIntentId: event.orderid,
      amount: event.amountInMinorUnits / 100,
      confirmation: { paymentId: event.id, currency: "RUB" },
      validate: ({ invoice, paymentIntents }) => {
        const intent = paymentIntents[0];
        if (providerInvoice.status !== "paid") {
          throw new Error("Conflict error. PayKeeper payment is not confirmed");
        }
        if (
          String(providerInvoice.id) !== props.providerId ||
          String(providerInvoice.paymentid) !== event.id ||
          providerInvoice.orderid?.toLowerCase() !==
            event.orderid.toLowerCase() ||
          (providerInvoice.clientid ?? "") !== event.clientid ||
          paykeeperAmountInMinorUnits(String(providerInvoice.pay_amount)) !==
            event.amountInMinorUnits ||
          providerMinorUnits(invoice.amount) !== event.amountInMinorUnits ||
          providerMinorUnits(intent.amount) !== event.amountInMinorUnits
        ) {
          throw new Error(
            "Validation error. PayKeeper payment does not match the invoice",
          );
        }
      },
    });
  }
}
