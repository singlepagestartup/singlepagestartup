import "reflect-metadata";
import {
  ProviderCheckoutRejected,
  type ProviderCheckout,
} from "../../startup/provider-checkout";
import type { IExecuteProps as ISettlementProps } from "../settlement";
import { injectable, unmanaged } from "inversify";
import { Table } from "@sps/billing/models/payment-intent/backend/repository/database";
import { RBAC_SECRET_KEY, TELEGRAM_SERVICE_BOT_TOKEN } from "@sps/shared-utils";
import { api as invoiceApi } from "@sps/billing/models/invoice/sdk/server";
import { IModel as IInvoice } from "@sps/billing/models/invoice/sdk/model";
import { Bot, GrammyError } from "grammy";

export type IServiceProceedProps =
  | {
      entity: (typeof Table)["$inferSelect"];
      action: "create";
      account: string;
      currency: string;
      metadata: {
        paymentIntentId: string;
      };
    }
  | {
      action: "webhook";
      data: {
        currency: string;
        total_amount: number;
        invoice_payload: string;
        telegram_payment_charge_id: string;
        provider_payment_charge_id: string;
      };
    };

interface IConstructorProps {
  checkout: Pick<ProviderCheckout, "run">;
  settle: (props: ISettlementProps) => Promise<IInvoice>;
}

@injectable()
export class Service {
  constructor(@unmanaged() private readonly dependencies: IConstructorProps) {}

  static configuration() {
    if (!TELEGRAM_SERVICE_BOT_TOKEN) {
      throw new Error(
        "Configuration error. TELEGRAM_SERVICE_BOT_TOKEN secret key not found",
      );
    }
    return TELEGRAM_SERVICE_BOT_TOKEN;
  }

  async proceed(props: IServiceProceedProps) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY not found");
    }

    const botToken = Service.configuration();

    if (props.action === "create") {
      const bot = new Bot(botToken);
      return this.dependencies.checkout.run(
        props.entity,
        {
          amount: props.entity.amount,
          status: "open",
          provider: "telegram-star",
        },
        async (invoice) => {
          try {
            await bot.api.sendInvoice(
              props.account,
              "Invoice created",
              "Pay invoice to get the target good",
              invoice.id,
              "XTR",
              [{ label: "Star", amount: props.entity.amount }],
            );
          } catch (error) {
            if (
              error instanceof GrammyError &&
              [400, 401, 403, 404, 429].includes(error.error_code)
            ) {
              throw new ProviderCheckoutRejected(
                "Telegram rejected invoice creation",
              );
            }
            throw error;
          }
          return {};
        },
      );
    } else {
      const invoices = await invoiceApi.find({
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "eq",
                value: props.data.invoice_payload,
              },
            ],
          },
        },
        options: {
          headers: {
            "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
            "Cache-Control": "no-store",
          },
        },
      });

      if (!invoices?.length) {
        throw new Error("Not Found error. Invoice not found");
      }

      if (invoices.length > 1) {
        throw new Error("Validation error. Multiple invoices found");
      }

      const invoice = invoices[0];

      this.assertSuccessfulTelegramStarPayment({
        invoice,
        data: props.data,
      });

      await this.dependencies.settle({
        invoiceId: invoice.id,
        provider: "telegram-star",
        amount: props.data.total_amount,
        confirmation: {
          paymentId: props.data.telegram_payment_charge_id,
          chargeId: props.data.provider_payment_charge_id || undefined,
          currency: props.data.currency,
        },
        settledProviderId: props.data.telegram_payment_charge_id,
      });

      return { code: 0 };
    }
  }

  protected assertSuccessfulTelegramStarPayment(props: {
    invoice: IInvoice;
    data: Extract<IServiceProceedProps, { action: "webhook" }>["data"];
  }) {
    if (props.data.currency !== "XTR") {
      throw new Error("Validation error. Telegram Star currency must be XTR");
    }

    if (!props.data.telegram_payment_charge_id) {
      throw new Error(
        "Validation error. Telegram payment charge id is required",
      );
    }

    if (props.invoice.provider !== "telegram-star") {
      throw new Error(
        "Validation error. Invoice provider is not telegram-star",
      );
    }

    if (props.invoice.id !== props.data.invoice_payload) {
      throw new Error("Validation error. Invoice payload does not match");
    }

    if (Number(props.invoice.amount) !== Number(props.data.total_amount)) {
      throw new Error("Validation error. Telegram Star amount does not match");
    }
  }
}
