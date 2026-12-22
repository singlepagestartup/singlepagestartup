import { z } from "zod";
import "reflect-metadata";
import {
  ProviderCheckoutRejected,
  type ProviderCheckout,
} from "../../startup/provider-checkout";
import { injectable, unmanaged } from "inversify";
import { Table } from "@sps/billing/models/payment-intent/backend/repository/database";
import {
  RBAC_SECRET_KEY,
  NEXT_PUBLIC_HOST_SERVICE_URL,
  PAYKEEPER_BASE_URL,
  PAYKEEPER_API_LOGIN,
  PAYKEEPER_API_PASSWORD,
  PAYKEEPER_WEBHOOK_SECRET,
  PAYKEEPER_SUCCESS_URL,
  PAYKEEPER_FAIL_URL,
} from "@sps/shared-utils";
import { IModel as IInvoice } from "@sps/billing/models/invoice/sdk/model";
import {
  verifyPaykeeperWebhook,
  providerMinorUnits,
  parseExactMonetaryAmount,
} from "@sps/backend-utils";
import type { Service as InvoiceService } from "@sps/billing/models/invoice/backend/app/api/src/lib/service";
import type { Service as PaymentIntentsToInvoicesService } from "@sps/billing/relations/payment-intents-to-invoices/backend/app/api/src/lib/service";
import type { IExecuteProps as ISettlementProps } from "../paykeeper-settlement";

interface IMetadata {
  ecommerceModule?: {
    orders?: Array<{
      id: string;
      purchaseCharges?: {
        title: string;
        amount: string;
        quantity: number;
        role: string;
      }[];
      ordersToProducts?: Array<{
        id: string;
        quantity: number;
        products?: Array<{
          id: string;
          title?: {
            [key: string]: string;
          };
          adminTitle?: string;
          productsToAttributes?: Array<{
            attributes?: Array<{
              number?: string;
              attributesKeysToAttributes?: Array<{
                attributeKey?: {
                  type?: string;
                  field?: string;
                };
              }>;
            }>;
            attributesToBillingModuleCurrencies?: Array<{
              id: string;
              billingModuleCurrencyId: string;
              attributeId: string;
              billingModuleCurrency?: {
                id?: string;
                slug?: string;
                symbol?: string;
              };
            }>;
          }>;
        }>;
      }>;
    }>;
  };
  clientPhone?: string;
  serviceName?: string;
}

export interface IPayKeeperTokenResponse {
  token: string;
}

export interface IPayKeeperCartItem {
  name: string;
  price: number;
  quantity: number;
  sum: number;
  tax:
    | "none"
    | "vat0"
    | "vat5"
    | "vat7"
    | "vat10"
    | "vat20"
    | "vat105"
    | "vat107"
    | "vat110"
    | "vat120";
  item_type?:
    | "goods"
    | "service"
    | "work"
    | "excise"
    | "ip"
    | "payment"
    | "agent"
    | "property_right"
    | "non_operating"
    | "sales_tax"
    | "resort_fee"
    | "other"
    | "exc_uncoded"
    | "exc_coded"
    | "goods_uncoded"
    | "goods_coded";
  payment_type?:
    | "prepay"
    | "part_prepay"
    | "advance"
    | "full"
    | "part_credit"
    | "credit"
    | "credit_payment";
  item_id?: string;
  item_code?: string;
  item_code_b64?: string;
  items_in_package?: number;
  items_sold_from_package?: number;
  measure?: string;
  item_country?: string;
  customs_declaration?: string;
  excise?: number;
  industry_attribute?: Array<{
    [key: string]: string | number | boolean;
  }>;
  item_code_validated?: boolean;
  agent?: {
    [key: string]: string | number | boolean;
  };
  supplier?: {
    [key: string]: string | number | boolean;
  };
}

export interface IPayKeeperServiceName {
  cart?: string;
  receipt_properties?: string;
  lang?: "ru" | "en";
  user_result_callback?: string;
  service_name?: string;
}

export interface IPayKeeperPaymentData {
  pay_amount: number;
  clientid?: string;
  orderid: string;
  client_email: string;
  client_phone?: string;
  expiry?: string;
  token: string;
  service_name?: string | IPayKeeperServiceName;
}

export interface IPayKeeperPaymentResponse {
  invoice_id?: string;
  invoice_url?: string;
  invoice?: string;
  result?: string;
  msg?: string;
  error_code?: string;
}

export interface IPayKeeperWebhookData {
  id: string;
  sum: string;
  clientid: string;
  orderid: string;
  key: string;
  pk_hostname: string;
  ps_id: string;
  client_email: string;
  client_phone: string;
  service_name: string;
  fop_receipt_key: string;
  obtain_datetime: string;
}

export interface IPayKeeperInvoiceData {
  id: string;
  status: "created" | "sent" | "paid" | "expired";
  pay_amount: string;
  clientid: string;
  orderid: string;
  service_name: string;
  client_email: string;
  client_phone: string;
  expiry_datetime: string;
  created_datetime: string;
  paid_datetime: string | null;
  user_id: number;
  paymentid: string | null;
}

export type IServiceProceedProps =
  | {
      entity: (typeof Table)["$inferSelect"];
      action: "create";
      email: string;
      currency: string;
      metadata: {
        paymentIntentId: string;
        clientPhone?: string;
        serviceName?: string;
      };
    }
  | {
      action: "webhook";
      data: IPayKeeperWebhookData;
      rawBody: string;
      headers: {
        "x-content-hmac"?: string;
        "content-hmac"?: string;
      };
    };

interface IConstructorProps {
  checkout: Pick<ProviderCheckout, "prepare" | "run">;
  invoice: Pick<InvoiceService, "findById">;
  paymentIntentsToInvoices: Pick<PaymentIntentsToInvoicesService, "find">;
  settle: (props: ISettlementProps) => Promise<void>;
}

@injectable()
export class Service {
  constructor(@unmanaged() private readonly dependencies: IConstructorProps) {}

  protected async authHeaders() {
    if (!PAYKEEPER_API_LOGIN) {
      throw new Error("Configuration error. Paykeeper API login not found");
    }

    if (!PAYKEEPER_API_PASSWORD) {
      throw new Error("Configuration error. Paykeeper API password not found");
    }

    const basic = Buffer.from(
      `${PAYKEEPER_API_LOGIN}:${PAYKEEPER_API_PASSWORD}`,
    ).toString("base64");
    return {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    };
  }

  protected async getSecurityToken(): Promise<string> {
    try {
      const response = await fetch(
        `${PAYKEEPER_BASE_URL}/info/settings/token/`,
        {
          method: "GET",
          headers: await this.authHeaders(),
        },
      );

      if (!response.ok) {
        throw new Error(
          `Internal error. PayKeeper token request failed: ${response.status} ${response.statusText}`,
        );
      }

      const tokenResponse: IPayKeeperTokenResponse = z
        .object({ token: z.string() })
        .parse(await response.json());

      if (!tokenResponse.token) {
        throw new Error(
          "Internal error. PayKeeper did not return security token",
        );
      }

      return tokenResponse.token;
    } catch (error) {
      throw new Error(`Internal error. Failed to get security token: ${error}`);
    }
  }

  protected async getInvoiceData(
    invoiceId: string,
  ): Promise<IPayKeeperInvoiceData> {
    try {
      const authHeaders = await this.authHeaders();

      const requestUrl = `${PAYKEEPER_BASE_URL}/info/invoice/byid/?id=${encodeURIComponent(invoiceId)}`;

      const response = await fetch(requestUrl, {
        method: "GET",
        headers: authHeaders,
      });

      if (!response.ok) {
        throw new Error(
          `Internal error. PayKeeper invoice request failed: ${response.status}`,
        );
      }

      const responseText = await response.text();

      let invoiceResponse: IPayKeeperInvoiceData;
      try {
        const parsed = JSON.parse(responseText);
        if (Array.isArray(parsed) && parsed.length !== 1)
          throw new Error("Invalid provider invoice response");
        invoiceResponse = Array.isArray(parsed) ? parsed[0] : parsed;
      } catch (parseError) {
        throw new Error("Internal error. Invalid PayKeeper invoice response");
      }

      if (
        !invoiceResponse ||
        typeof invoiceResponse !== "object" ||
        Array.isArray(invoiceResponse)
      ) {
        throw new Error(
          "Internal error. PayKeeper did not return invoice data",
        );
      }

      return invoiceResponse;
    } catch (error) {
      throw new Error(`Internal error. Failed to get invoice data: ${error}`);
    }
  }

  private async paidInvoiceForOrder(
    orderId: string,
    paymentId: string,
    since: Date | string,
  ) {
    const start = new Date(since);
    start.setUTCDate(start.getUTCDate() - 1);
    const end = new Date();
    end.setUTCDate(end.getUTCDate() + 1);
    const params = new URLSearchParams({
      query: orderId,
      start_date: start.toISOString().slice(0, 10),
      end_date: end.toISOString().slice(0, 10),
    });
    const response = await fetch(
      `${PAYKEEPER_BASE_URL}/info/invoice/search/?${params}`,
      { headers: await this.authHeaders() },
    );
    if (!response.ok)
      throw new Error("Internal error. PayKeeper invoice lookup failed");
    const rows = z
      .array(
        z.object({
          id: z.string().min(1),
          orderid: z.string(),
          paymentid: z.coerce.string().nullable(),
          status: z.string(),
        }),
      )
      .parse(await response.json());
    const matches = rows.filter(
      (row) =>
        row.orderid === orderId &&
        row.paymentid === paymentId &&
        row.status === "paid",
    );
    if (matches.length !== 1)
      throw new Error(
        "Conflict error. PayKeeper has no unique confirmed invoice for this attempt",
      );
    const invoice = await this.getInvoiceData(matches[0].id);
    if (String(invoice.id) !== matches[0].id)
      throw new Error("Conflict error. PayKeeper invoice ID changed");
    return invoice;
  }

  static validateCheckoutCurrency(currency: string) {
    if (currency.toLowerCase() !== "rub") {
      throw new Error("Validation error. PayKeeper supports RUB payments only");
    }
  }

  static configuration() {
    if (!PAYKEEPER_BASE_URL) {
      throw new Error("Configuration error. Paykeeper base url not found");
    }

    if (!PAYKEEPER_API_LOGIN) {
      throw new Error("Configuration error. Paykeeper API login not found");
    }

    if (!PAYKEEPER_API_PASSWORD) {
      throw new Error("Configuration error. Paykeeper API password not found");
    }

    if (!PAYKEEPER_WEBHOOK_SECRET) {
      throw new Error(
        "Configuration error. Paykeeper webhook secret not found",
      );
    }
    return {
      baseUrl: PAYKEEPER_BASE_URL,
      webhookSecret: PAYKEEPER_WEBHOOK_SECRET,
    };
  }

  async proceed(props: IServiceProceedProps) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC secret key not found");
    }

    const { baseUrl, webhookSecret } = Service.configuration();

    if (props.action === "create") {
      Service.validateCheckoutCurrency(props.currency);
      const paymentData: Omit<IPayKeeperPaymentData, "token"> = {
        pay_amount: providerMinorUnits(props.entity.amount) / 100,
        client_email: props.email,
        orderid: props.entity.id,
        client_phone: props.metadata.clientPhone,
        expiry: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
          .toISOString()
          .split("T")[0],
        service_name: {
          cart: JSON.stringify(this.buildCartFromMetadata(props.metadata)),
          service_name:
            props.metadata.serviceName || "SinglePageStartup Payment",
          lang: "ru",
        },
      };

      const securityToken = await this.dependencies.checkout.prepare(
        props.entity,
        () => this.getSecurityToken(),
      );
      return this.dependencies.checkout.run(
        props.entity,
        {
          amount: props.entity.amount,
          status: "open",
          successUrl: PAYKEEPER_SUCCESS_URL || NEXT_PUBLIC_HOST_SERVICE_URL,
          cancelUrl: PAYKEEPER_FAIL_URL || NEXT_PUBLIC_HOST_SERVICE_URL,
          provider: "paykeeper",
        },
        async (invoice) => {
          const formData = new URLSearchParams();

          Object.entries(paymentData).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
              if (key === "service_name" && typeof value === "object") {
                formData.append(key, JSON.stringify(value));
              } else {
                formData.append(key, String(value));
              }
            }
          });

          formData.append("token", securityToken);

          const response = await fetch(`${baseUrl}/change/invoice/preview/`, {
            method: "POST",
            headers: await this.authHeaders(),
            body: formData,
          });

          ProviderCheckoutRejected.checkResponse("PayKeeper", response);
          const paykeeperResponse: IPayKeeperPaymentResponse = z
            .object({
              invoice_id: z.string().optional(),
              invoice_url: z.httpUrl().optional(),
              result: z.string().optional(),
              msg: z.string().optional(),
            })
            .parse(await response.json());

          if (
            (response.ok || [400, 422].includes(response.status)) &&
            paykeeperResponse.result === "fail" &&
            !paykeeperResponse.invoice_id
          ) {
            const errorMessage = paykeeperResponse.msg || "Unknown error";
            throw new ProviderCheckoutRejected(
              `Internal error. PayKeeper invoice creation failed: ${errorMessage}`,
            );
          }

          if (
            !response.ok ||
            !paykeeperResponse.invoice_id ||
            !paykeeperResponse.invoice_url
          ) {
            throw new Error(
              "Internal error. PayKeeper did not confirm invoice creation",
            );
          }
          return {
            providerId: paykeeperResponse.invoice_id,
            paymentUrl: paykeeperResponse.invoice_url,
          };
        },
      );
    } else {
      const event = verifyPaykeeperWebhook({
        data: props.data,
        secret: webhookSecret,
      });
      if (!this.dependencies)
        throw new Error(
          "Configuration error. PayKeeper settlement dependencies not set",
        );
      const links = await this.dependencies.paymentIntentsToInvoices.find({
        params: {
          filters: {
            and: [
              {
                column: "paymentIntentId",
                method: "eq",
                value: event.orderid,
              },
            ],
          },
        },
      });
      if (!links?.length)
        throw new Error(
          "Not Found error. Payment intent to invoice relation not found",
        );
      if (links.length !== 1)
        throw new Error(
          "Conflict error. Ambiguous PayKeeper invoice association",
        );
      const invoice = await this.dependencies.invoice.findById({
        id: links[0].invoiceId,
      });
      if (!invoice || invoice.provider !== "paykeeper")
        throw new Error(
          "Validation error. PayKeeper invoice not found or has another provider",
        );
      const providerInvoice = invoice.providerId
        ? await this.getInvoiceData(invoice.providerId)
        : await this.paidInvoiceForOrder(
            event.orderid,
            event.id,
            invoice.createdAt,
          );
      await this.dependencies.settle({
        event,
        invoiceId: invoice.id,
        providerId: invoice.providerId ?? String(providerInvoice.id),
        ...(!invoice.providerId && { recoverProviderId: true as const }),
        providerInvoice,
      });
      return { ok: true, acknowledgment: event.acknowledgment };
    }
  }

  protected buildCartFromMetadata(metadata: IMetadata) {
    const cartItems: Array<{
      name: string;
      price: number;
      quantity: number;
      sum: number;
      tax: string;
      item_type: string;
      payment_type: string;
    }> = [];

    if (!metadata?.ecommerceModule?.orders) {
      return cartItems;
    }

    for (const order of metadata.ecommerceModule.orders) {
      if (order.purchaseCharges) {
        for (const charge of order.purchaseCharges) {
          const sum = parseExactMonetaryAmount(charge.amount);
          providerMinorUnits(sum);
          cartItems.push({
            name: charge.title,
            price: sum,
            quantity: 1,
            sum,
            tax: "none",
            item_type: charge.role === "product" ? "goods" : "service",
            payment_type: "full",
          });
        }
        continue;
      }
      if (!order.ordersToProducts) {
        continue;
      }

      for (const orderToProduct of order.ordersToProducts) {
        if (!orderToProduct.products) {
          continue;
        }

        for (const product of orderToProduct.products) {
          const rubProductCurrency = product.productsToAttributes?.filter(
            (productToAttribute) => {
              return productToAttribute.attributesToBillingModuleCurrencies?.find(
                (attributeToBillingModuleCurrency) => {
                  return (
                    attributeToBillingModuleCurrency?.billingModuleCurrency
                      ?.slug === "rub"
                  );
                },
              );
            },
          );

          if (!rubProductCurrency) {
            continue;
          }

          const productName = this.getProductName(product);
          const productPrice = this.getProductPrice(product);
          const quantity = orderToProduct.quantity || 1;

          cartItems.push({
            name: productName,
            price: providerMinorUnits(productPrice) / 100,
            quantity: quantity,
            sum:
              providerMinorUnits(
                parseExactMonetaryAmount(String(productPrice * quantity)),
              ) / 100,
            tax: "none",
            item_type: "goods",
            payment_type: "full",
          });
        }
      }
    }

    return cartItems;
  }

  protected getProductName(product: {
    title?: { [key: string]: string };
    adminTitle?: string;
  }): string {
    if (product.title?.ru) {
      return product.title.ru;
    }
    if (product.title?.en) {
      return product.title.en;
    }
    if (product.adminTitle) {
      return product.adminTitle;
    }
    return "Товар";
  }

  protected getProductPrice(product: {
    productsToAttributes?: Array<{
      attributes?: Array<{
        number?: string;
        attributesKeysToAttributes?: Array<{
          attributeKey?: {
            type?: string;
            field?: string;
          };
        }>;
      }>;
    }>;
  }): number {
    if (!product.productsToAttributes) {
      return 0;
    }

    for (const productToAttribute of product.productsToAttributes) {
      if (!productToAttribute.attributes) continue;

      for (const attribute of productToAttribute.attributes) {
        if (!attribute.attributesKeysToAttributes) continue;

        for (const attributeKeyToAttribute of attribute.attributesKeysToAttributes) {
          const attributeKey = attributeKeyToAttribute.attributeKey;

          if (
            attributeKey?.type === "price" &&
            attributeKey?.field === "number"
          ) {
            const priceValue = parseFloat(attribute.number || "0");
            return priceValue;
          }
        }
      }
    }

    return 0;
  }
}
