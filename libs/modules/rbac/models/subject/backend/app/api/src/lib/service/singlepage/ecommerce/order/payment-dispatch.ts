import { RBAC_SECRET_KEY } from "@sps/shared-utils";
import type { Service as PaymentIntent } from "@sps/billing/models/payment-intent/backend/app/api/src/lib/service";
import { api as billingModulePaymentIntentApi } from "@sps/billing/models/payment-intent/sdk/server";
import { logger, providerMinorUnits } from "@sps/backend-utils";
import { api as billingModulePaymentIntentsToCurrenciesApi } from "@sps/billing/relations/payment-intents-to-currencies/sdk/server";

interface IDispatchData {
  currencyId?: string;
  metadata?: Record<string, unknown>;
}

export class Service {
  constructor(private readonly service: PaymentIntent) {}

  async execute(id: string, provider: string, data: IDispatchData) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY not set");
    }
    const saved = await this.service.findById({ id });
    if (!saved) {
      throw new Error("Not Found error. Payment intent not found");
    }
    let entity = saved;
    const durableDispatch =
      Boolean(saved.checkoutDispatchState) &&
      saved.checkoutDispatchState !== "legacy";
    if (durableDispatch) {
      if (
        entity.checkoutProvider !== provider ||
        !entity.checkoutCurrencyId ||
        !entity.checkoutMetadata
      ) {
        throw new Error(
          "Conflict error. Payment attempt provider context does not match",
        );
      }
      data = {
        currencyId: entity.checkoutCurrencyId,
        metadata: entity.checkoutMetadata,
      };
    }
    if (!this.service.isProviderAllowed({ provider })) {
      throw new Error(`Validation error. Provider ${provider} is not allowed`);
    }

    if (durableDispatch && entity.checkoutDispatchState !== "prepared") {
      if (
        entity.amount === 0 &&
        entity.checkoutDispatchState === "dispatching"
      ) {
        return this.settleFreePayment(entity.id, provider, true);
      }
      return this.recoverInvoice(entity, provider);
    }

    if (!data.currencyId) {
      throw new Error("Validation error. Currency is required");
    }

    const currency = await this.service.module.currency.findById({
      id: data.currencyId,
    });

    if (!currency) {
      throw new Error("Not Found error. Currency not found");
    }
    providerMinorUnits(
      entity.amount,
      this.service.paymentProviderPrecision(provider, currency),
    );
    const email =
      typeof data.metadata?.email === "string" ? data.metadata.email : "";
    const account =
      typeof data.metadata?.account === "string" ? data.metadata.account : "";
    this.service.validateCheckoutProvider({
      entity,
      provider,
      currency: currency.slug,
      email,
      account,
    });

    if (!durableDispatch) {
      await billingModulePaymentIntentsToCurrenciesApi.create({
        data: {
          paymentIntentId: entity.id,
          currencyId: currency.id,
        },
        options: {
          headers: {
            "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
          },
        },
      });
    }

    const normalizeSubscription =
      entity.amount !== 0 &&
      entity.type === "subscription" &&
      (["0xprocessing", "paykeeper", "telegram-star"].includes(provider) ||
        provider.includes("payselection"));
    if (normalizeSubscription && !durableDispatch) {
      await billingModulePaymentIntentApi.update({
        id: entity.id,
        data: { type: "one_off" },
        options: { headers: { "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY } },
      });
    }

    if (durableDispatch) {
      const claimed = await this.service.claimCheckoutDispatch({
        id: entity.id,
        provider,
        ...(normalizeSubscription && { normalizeSubscription: true }),
      });
      if (!claimed) {
        const current = await this.service.findById({ id: entity.id });
        if (!current) {
          throw new Error("Not Found error. Payment intent not found");
        }
        return this.recoverInvoice(current, provider);
      }
      entity = claimed;
    }

    logger.debug("currency", currency);

    let result: unknown;

    if (entity.amount === 0) {
      return this.settleFreePayment(entity.id, provider, durableDispatch);
    }

    const metadata = { ...data.metadata, paymentIntentId: entity.id };
    if (provider === "stripe") {
      result = await this.service.stripe({
        entity,
        action: "create",
        email,
        currency: currency.slug,
        metadata: {
          email,
          paymentIntentId: id,
        },
      });
    } else if (provider === "0xprocessing") {
      result = await this.service.OxProcessing({
        action: "create",
        email,
        metadata: {
          paymentIntentId: id,
        },
        entity,
      });
    } else if (provider.includes("payselection")) {
      const credentialsType = provider.includes("international")
        ? "INT"
        : "RUB";
      result = await this.service.payselection({
        credentialsType,
        currency: currency.slug,
        entity,
        action: "create",
        email,
      });
    } else if (provider === "cloudpayments") {
      result = await this.service.cloudpayments({
        entity,
        action: "create",
        currency: currency.slug,
        email,
        metadata,
      });
    } else if (provider === "tiptoppay") {
      result = await this.service.tiptoppay({
        entity,
        action: "create",
        currency: currency.slug,
        email,
        metadata,
      });
    } else if (provider === "dummy") {
      result = await this.service.dummy({
        entity,
        action: "create",
      });
    } else if (provider === "paykeeper") {
      result = await this.service.paykeeper({
        entity,
        action: "create",
        email,
        currency: currency.slug,
        metadata,
      });
    } else if (provider === "telegram-star") {
      result = await this.service.telegramStar({
        entity,
        action: "create",
        currency: currency.slug,
        account,
        metadata,
      });
    }

    if (durableDispatch) {
      await this.service.markCheckoutExposed({ id: entity.id });
    }
    return this.publicResult(result);
  }

  private async settleFreePayment(
    id: string,
    provider: string,
    durable: boolean,
  ) {
    const paidIntent = await this.service.settleFreePayment(id, provider);
    if (durable) {
      await this.service.markCheckoutExposed({ id });
    }
    return this.publicResult(paidIntent);
  }

  private async recoverInvoice(
    entity: NonNullable<Awaited<ReturnType<PaymentIntent["findById"]>>>,
    provider: string,
  ) {
    const links = await this.service.module.paymentIntentsToInvoices.find({
      params: {
        filters: {
          and: [{ column: "paymentIntentId", method: "eq", value: entity.id }],
        },
      },
    });
    if (links.length) {
      const invoices = await this.service.module.invoice.find({
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "inArray",
                value: links.map((link) => link.invoiceId),
              },
            ],
          },
        },
      });
      const invoiceProvider = this.service.cardInvoiceProvider(provider);
      const invoice = invoices.find(
        (entry) =>
          entry.provider === invoiceProvider &&
          (entry.status === "paid" ||
            (["open", "draft"].includes(entry.status) &&
              (entry.paymentUrl ||
                (provider === "telegram-star" &&
                  entity.checkoutDispatchState === "exposed")))),
      );
      if (invoice) {
        return invoice;
      }
    }
    throw new Error(
      "Conflict error. Payment dispatch is already in progress or its outcome is unknown",
    );
  }

  private publicResult(result: unknown): unknown {
    if (!result || typeof result !== "object" || Array.isArray(result)) {
      return result;
    }
    const {
      checkoutProvider,
      checkoutCurrencyId,
      checkoutMetadata,
      checkoutDispatchState,
      checkoutDispatchStartedAt,
      ...output
    } = result as Record<string, unknown>;
    return output;
  }
}
