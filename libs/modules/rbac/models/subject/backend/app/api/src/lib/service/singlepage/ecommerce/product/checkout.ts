import { DepositWallets } from "../../billing/accounts/deposits";
import { Service as InitialGrantProducts } from "../../billing/initial-grant-products";
import type { SubjectServiceDependencies } from "../../index";
import type { IEcommerceProductCheckoutInput } from "@sps/rbac/models/subject/sdk/model";
import { ECOMMERCE_ORDER_LINE_QUANTITY_BOUNDS as quantityBounds } from "@sps/shared-utils";
import { z } from "zod";
import {
  assertSingleUnitPerOrder,
  providerMinorUnits,
} from "@sps/backend-utils";

export interface IExecuteProps {
  id: string;
  productId: string;
  data: IEcommerceProductCheckoutInput;
}
export type ICheckout = (props: IExecuteProps) => Promise<unknown>;
export interface IConstructorProps {
  service: SubjectServiceDependencies<
    "findById" | "ecommerceModuleOrderCreate" | "ecommerceOrderCheckout"
  >;
}

export class Service {
  constructor(readonly service: IConstructorProps["service"]) {}
  async execute({ id, productId, data }: IExecuteProps) {
    if (!id || !productId || !data || typeof data !== "object") {
      throw new Error(
        "Validation error. Subject, Product and data are required",
      );
    }
    const quantity = data.quantity ?? 1;
    if (
      !Number.isSafeInteger(quantity) ||
      quantity < quantityBounds.min ||
      quantity > quantityBounds.max
    ) {
      throw new Error(
        `Validation error. Quantity must be an integer between ${quantityBounds.min} and ${quantityBounds.max}`,
      );
    }
    if (
      !this.service.modules.ecommerce.order.paymentIntent.isProviderAllowed({
        provider: data.provider,
      })
    ) {
      throw new Error(
        "Validation error. Selected payment provider is unavailable",
      );
    }
    const product = await this.service.modules.ecommerce.product.findById({
      id: productId,
    });
    if (!product) {
      throw new Error("Not Found error. Product not found");
    }
    assertSingleUnitPerOrder(product, quantity);
    if (
      await new InitialGrantProducts(
        this.service.modules.ecommerce.storesToProducts,
      ).includes(product.id)
    ) {
      throw new Error(
        "Permission error. Initial Free is available only through authentication bootstrap",
      );
    }
    const offers =
      await this.service.modules.ecommerce.storesToProducts.offersForProduct({
        productId,
        ...(data.storeId ? { storeId: data.storeId } : {}),
      });
    let offer;
    if (data.offerId) {
      offer = offers.find((candidate) => candidate.id === data.offerId);
    } else if (offers.length === 1) {
      offer = offers[0];
    }
    if (!offer) {
      throw new Error(
        "Validation error. Choose one available store offer before checkout",
      );
    }
    let currencyId =
      data.billingModule?.currency?.id ?? data.billingModuleCurrencyId ?? "";
    let quote = await this.service.modules.ecommerce.storesToProducts.quote({
      offerId: offer.id,
      quantity,
      currencyId,
      destination: data.destination,
      services: data.services,
    });
    if (!currencyId) {
      const defaults = await this.service.modules.billing.currency.find({
        params: {
          filters: {
            and: [{ column: "isDefault", method: "eq", value: true }],
          },
        },
      });
      currencyId =
        defaults.find((currency: { id: string }) =>
          quote.currencyIds.includes(currency.id),
        )?.id ??
        quote.currencyIds[0] ??
        "";
      if (currencyId) {
        quote = await this.service.modules.ecommerce.storesToProducts.quote({
          offerId: offer.id,
          quantity,
          currencyId,
          destination: data.destination,
          services: data.services,
        });
      }
    }
    if (
      data.expectedQuoteVersion &&
      data.expectedQuoteVersion !== quote.version
    ) {
      throw new Error(
        "Conflict error. Offer terms changed. Review the new price",
      );
    }
    if (
      !currencyId ||
      quote.amount === null ||
      quote.issues.length ||
      !quote.currencyIds.includes(currencyId)
    ) {
      throw new Error(
        `Validation error. Complete the offer selection before checkout. ${quote.issues.map((issue) => issue.message).join("; ")}`,
      );
    }
    const currency = await this.service.modules.billing.currency.findById({
      id: currencyId,
    });
    if (!currency) {
      throw new Error("Validation error. Checkout currency is unavailable");
    }
    providerMinorUnits(
      quote.amount,
      this.service.modules.ecommerce.order.paymentIntent.paymentProviderPrecision(
        data.provider,
        currency,
      ),
    );
    const entity = await this.service.findById({ id });
    if (!entity) {
      throw new Error("Not Found error. Subject not found");
    }
    if (data.provider !== "telegram-star") {
      if (
        data.email &&
        !z.string().trim().email().safeParse(data.email).success
      ) {
        throw new Error("Validation error. Receipt email must be valid");
      }
      if (!data.email) {
        const identities = await this.service.module.subjectsToIdentities.find({
          params: {
            filters: {
              and: [{ column: "subjectId", method: "eq", value: id }],
            },
            limit: 1,
          },
        });
        if (!identities.length) {
          throw new Error("Validation error. Email is required for checkout.");
        }
      }
    }
    if (quote.walletDeposit && product.type !== "one_off") {
      throw new Error(
        "Configuration error. Wallet deposits require a one-off product",
      );
    }
    if (
      quote.walletDeposit &&
      !this.service.modules.ecommerce.order.paymentIntent.isWalletDepositPaymentProvider(
        data.provider,
      )
    ) {
      throw new Error(
        "Validation error. Selected payment provider is unavailable for wallet deposits",
      );
    }
    const depositWalletId = quote.walletDeposit
      ? await new DepositWallets(
          this.service.module.subjectsToBillingModuleWallets,
          this.service.modules.billing,
          this.service.modules.ecommerce.storesToBillingModuleWallets,
        ).select(id, quote, data.depositWalletId)
      : undefined;
    const created = await this.service.ecommerceModuleOrderCreate({
      subjectId: id,
      productId,
      offerId: offer.id,
      expectedQuoteVersion: quote.version,
      storeId: offer.storeId,
      quantity,
      billingModuleCurrencyId: currencyId,
      destination: data.destination,
      services: data.services,
      comment: data.comment,
    });
    const result = await this.service.ecommerceOrderCheckout({
      id,
      email: data.email,
      account: data.account,
      provider: data.provider,
      ...(depositWalletId && { depositWalletId }),
      ecommerceModule: { orders: [{ id: created.orderId }] },
      comment: data.comment,
    });
    return result;
  }
}
