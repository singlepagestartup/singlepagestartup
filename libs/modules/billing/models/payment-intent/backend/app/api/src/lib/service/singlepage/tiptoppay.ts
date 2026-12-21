import { z } from "zod";
import "reflect-metadata";
import {
  ProviderCheckoutRejected,
  type ProviderCheckout,
} from "../startup/provider-checkout";
import type { IExecuteProps as ISettlementProps } from "./settlement";
import { injectable, unmanaged } from "inversify";
import { Table } from "@sps/billing/models/payment-intent/backend/repository/database";
import {
  RBAC_SECRET_KEY,
  TIPTOPPAY_PUBLIC_ID,
  TIPTOPPAY_API_SECRET,
  NEXT_PUBLIC_HOST_SERVICE_URL,
} from "@sps/shared-utils";
import type { Service as Payments } from "./index";
import { IModel as IInvoice } from "@sps/billing/models/invoice/sdk/model";
import * as crypto from "crypto";

export type IServiceProceedProps =
  | {
      entity: (typeof Table)["$inferSelect"];
      action: "create";
      email: string;
      currency: string;
      metadata: {
        paymentIntentId: string;
      };
    }
  | {
      action: "webhook";
      data: {
        TransactionId: string;
        Amount: number;
        Currency: "KZT" | "USD" | "EUR" | "GBP";
        PaymentAmount: string;
        PaymentCurrency: "KZT" | "USD" | "EUR" | "GBP";
        DateTime: string;
        CardId?: string;
        CardFirstSix?: string;
        CardLastFour?: string;
        CardType: "Visa" | "Mastercard" | "Maestro";
        CardExpDate: string;
        TestMode: boolean;
        Status: "Authorized" | "Completed";
        OperationType: "Payment" | "CardPayout";
        GatewayName?: string;
        InvoiceId?: string;
        AccountId?: string;
        SubscriptionId?: string;
        CustomFields: any;
        Data: string;
      };
      rawBody: string;
      headers: {
        "x-content-hmac": string;
        "content-hmac": string;
      };
    };

interface IConstructorProps {
  checkout: Pick<ProviderCheckout, "run">;
  invoices: Pick<Payments["module"]["invoice"], "find">;
  settle: (props: ISettlementProps) => Promise<IInvoice>;
}

@injectable()
export class Service {
  constructor(@unmanaged() private readonly dependencies: IConstructorProps) {}

  static checkoutCurrency(currency: string) {
    const parsed = z
      .enum(["KZT", "USD", "EUR", "GBP"])
      .safeParse(currency.toUpperCase());
    if (!parsed.success) {
      throw new Error(
        "Validation error. TipTopPay checkout currency is unsupported",
      );
    }
    return parsed.data;
  }

  static configuration() {
    if (!TIPTOPPAY_PUBLIC_ID) {
      throw new Error("Configuration error. Tiptoppay public id not found");
    }

    if (!TIPTOPPAY_API_SECRET) {
      throw new Error("Configuration error. Tiptoppay API secret not found");
    }
    return { publicId: TIPTOPPAY_PUBLIC_ID, secret: TIPTOPPAY_API_SECRET };
  }

  async proceed(props: IServiceProceedProps) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC secret key not found");
    }

    const { publicId, secret } = Service.configuration();

    if (props.action === "create") {
      const currency = Service.checkoutCurrency(props.currency);
      return this.dependencies.checkout.run(
        props.entity,
        {
          amount: props.entity.amount,
          status: "open",
          successUrl: NEXT_PUBLIC_HOST_SERVICE_URL,
          cancelUrl: NEXT_PUBLIC_HOST_SERVICE_URL,
          provider: "tiptoppay",
        },
        async (invoice) => {
          const checkoutData: {
            Amount: number;
            Currency: typeof currency;
            Description: string;
            Email: string;
            RequireConfirmation?: boolean;
            SendEmail?: boolean;
            InvoiceId?: string;
            AccountId?: string;
            OfferUri?: string;
            Phone?: string;
            SendSms?: boolean;
            SendViber?: boolean;
            CultureName?: "ru-RU" | "en-US";
            SubscriptionBehavior?: "CreateWeekly" | "CreateMonthly";
            SuccessRedirectUrl?: string;
            FailRedirectUrl?: string;
            JsonData?: any;
          } = {
            Amount: props.entity.amount,
            Currency: currency,
            Description: `Checkout invoice id: ${props.entity.id}`,
            Email: props.email,
            JsonData: { ...props.metadata, invoiceId: invoice.id },
          };

          const response = await fetch(
            "https://api.tiptoppay.kz/orders/create",
            {
              method: "POST",
              body: JSON.stringify(checkoutData),
              headers: {
                "Content-Type": "application/json",
                Authorization: `Basic ${Buffer.from(`${publicId}:${secret}`).toString("base64")}`,
              },
            },
          );
          ProviderCheckoutRejected.checkResponse("TipTopPay", response);
          const data = (await response.json()) as {
            Success?: unknown;
            Model?: { InternalId?: unknown } | null;
          } | null;
          if (
            (response.ok || [400, 422].includes(response.status)) &&
            data?.Success === false &&
            !data.Model?.InternalId
          ) {
            throw new ProviderCheckoutRejected(
              "Payment provider rejected invoice creation",
            );
          }
          if (!response.ok)
            throw new Error(
              "Payment provider did not confirm invoice creation",
            );
          const checkout = z
            .object({
              Model: z.object({ InternalId: z.number(), Url: z.httpUrl() }),
            })
            .parse(data);
          return {
            providerId: String(checkout.Model.InternalId),
            paymentUrl: checkout.Model.Url,
          };
        },
      );
    } else {
      const parsedData:
        | {
            paymentIntentId?: string;
            invoiceId: string;
          }
        | undefined = JSON.parse(props.data?.Data);

      if (!parsedData) {
        throw new Error("Not Found error. Data in transaction not found");
      }

      const invoices = await this.dependencies.invoices.find({
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "eq",
                value: parsedData.invoiceId,
              },
            ],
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

      const signature = crypto
        .createHmac("sha256", secret)
        .update(props.rawBody)
        .digest("base64");

      if (signature !== props.headers["content-hmac"]) {
        throw new Error("Validation error. Signature mismatch");
      }

      if (props.data.Status === "Completed") {
        if (props.data.OperationType !== "Payment")
          throw new Error(
            "Validation error. Only incoming payments can settle an invoice",
          );
        await this.dependencies.settle({
          ...(parsedData.paymentIntentId && {
            paymentIntentId: parsedData.paymentIntentId,
          }),
          invoiceId: invoice.id,
          provider: "tiptoppay",
          providerId: invoice.providerId,
          amount: Number(props.data.Amount),
          confirmation: {
            paymentId: String(props.data.TransactionId ?? ""),
            currency: props.data.Currency,
          },
        });
      }

      return { code: 0 };
    }
  }
}
