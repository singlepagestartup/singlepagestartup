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
  CLOUDPAYMENTS_API_SECRET,
  CLOUDPAYMENTS_PUBLIC_ID,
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
        Currency: "RUB" | "USD" | "EUR" | "GBP";
        PaymentAmount: string;
        PaymentCurrency: "RUB" | "USD" | "EUR" | "GBP";
        DateTime: string;
        CardId?: string;
        CardFirstSix?: string;
        CardLastFour?: string;
        CardType: "Visa" | "Mastercard" | "Maestro" | "МИР";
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
      .enum(["RUB", "USD", "EUR", "GBP"])
      .safeParse(currency.toUpperCase());
    if (!parsed.success) {
      throw new Error(
        "Validation error. CloudPayments checkout currency is unsupported",
      );
    }
    return parsed.data;
  }

  async findCompletedPayment(invoice: IInvoice) {
    if (!CLOUDPAYMENTS_PUBLIC_ID || !CLOUDPAYMENTS_API_SECRET) {
      throw new Error(
        "Configuration error. CloudPayments credentials not found",
      );
    }

    const createdFrom = new Date(invoice.createdAt).toISOString();
    const checkedAt = new Date().toISOString();
    const pageSchema = z.object({
      Success: z.literal(true),
      Model: z.array(
        z.object({
          Status: z.string(),
          Type: z.number(),
          Refunded: z.boolean(),
          Amount: z.number(),
          TransactionId: z.union([z.string().min(1), z.number().int().safe()]),
          Currency: z.string().min(1),
          JsonData: z.string().nullish(),
        }),
      ),
    });
    const credentials = Buffer.from(
      `${CLOUDPAYMENTS_PUBLIC_ID}:${CLOUDPAYMENTS_API_SECRET}`,
    ).toString("base64");
    let pageNumber = 1;
    let hasMore: boolean;
    do {
      const response = await fetch(
        "https://api.cloudpayments.ru/v2/payments/list",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Basic ${credentials}`,
          },
          body: JSON.stringify({
            CreatedDateGte: createdFrom,
            CreatedDateLte: checkedAt,
            PageNumber: pageNumber,
            Statuses: ["Completed"],
            TimeZone: "UTC",
          }),
        },
      );
      if (!response.ok) {
        throw new Error(
          `Internal error. CloudPayments lookup failed (HTTP ${response.status})`,
        );
      }
      const page = pageSchema.safeParse(await response.json());
      if (!page.success) {
        throw new Error(
          "Internal error. Invalid CloudPayments transaction list",
        );
      }
      for (const transaction of page.data.Model) {
        if (
          transaction.Status !== "Completed" ||
          transaction.Type !== 0 ||
          transaction.Refunded ||
          !transaction.JsonData
        ) {
          continue;
        }
        let metadata;
        try {
          metadata = JSON.parse(transaction.JsonData);
        } catch {
          continue;
        }
        if (metadata?.invoiceId === invoice.id) {
          return {
            ...transaction,
            paymentIntentId:
              typeof metadata.paymentIntentId === "string"
                ? metadata.paymentIntentId
                : undefined,
          };
        }
      }
      hasMore = page.data.Model.length === 100;
      pageNumber++;
    } while (hasMore);
    return null;
  }

  static configuration() {
    if (!CLOUDPAYMENTS_PUBLIC_ID) {
      throw new Error("Configuration error. CloudPayments public id not found");
    }

    if (!CLOUDPAYMENTS_API_SECRET) {
      throw new Error(
        "Configuration error. CloudPayments API secret not found",
      );
    }
    return {
      publicId: CLOUDPAYMENTS_PUBLIC_ID,
      secret: CLOUDPAYMENTS_API_SECRET,
    };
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
          provider: "cloudpayments",
        },
        async (invoice) => {
          const checkoutData: {
            Amount: number;
            Currency: "RUB" | "USD" | "EUR" | "GBP";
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
            JsonData: {
              ...props.metadata,
              paymentIntentId: props.entity.id,
              invoiceId: invoice.id,
            },
          };

          const response = await fetch(
            "https://api.cloudpayments.ru/orders/create",
            {
              method: "POST",
              body: JSON.stringify(checkoutData),
              headers: {
                "Content-Type": "application/json",
                Authorization: `Basic ${Buffer.from(`${publicId}:${secret}`).toString("base64")}`,
                "X-Request-ID": props.entity.id,
              },
            },
          );
          ProviderCheckoutRejected.checkResponse("CloudPayments", response);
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
          if (!response.ok) {
            throw new Error(
              "Payment provider did not confirm invoice creation",
            );
          }
          const checkout = z
            .object({
              Success: z.literal(true),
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
      const signature = crypto
        .createHmac("sha256", secret)
        .update(props.rawBody)
        .digest("base64");

      if (signature !== props.headers["content-hmac"]) {
        throw new Error("Validation error. Signature mismatch");
      }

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

      if (props.data.Status === "Completed") {
        if (props.data.OperationType !== "Payment") {
          throw new Error(
            "Validation error. Only incoming payments can settle an invoice",
          );
        }
        await this.dependencies.settle({
          ...(parsedData.paymentIntentId && {
            paymentIntentId: parsedData.paymentIntentId,
          }),
          invoiceId: invoice.id,
          provider: "cloudpayments",
          ...(invoice.providerId && { providerId: invoice.providerId }),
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
