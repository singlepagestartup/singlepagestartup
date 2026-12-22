import { isMeteredPaymentMode } from "@sps/ecommerce/models/order/sdk/model";
import { addMoney, getHttpErrorType, logger } from "@sps/backend-utils";
import { currencyPrecision } from "@sps/shared-utils";
import type { ICustomerWorkOrderSummary } from "@sps/rbac/models/subject/sdk/model";
import type { Service as SubjectService } from "../../../index";
import { Service as WorkExpenses } from "../../../../startup/ecommerce/order/work-expenses";
import { criteria, inIds } from "../utils";

interface IFindProps {
  subjectId: string;
  orderId: string;
  productId?: string | null;
  offerId?: string;
}

interface IOrderItemContext {
  product: string;
  variant?: string;
  quantity: number;
  description?: string;
}

export class Service {
  constructor(readonly subject: SubjectService) {}

  async forRun(task: {
    id: string;
    customerId: string;
    storeId: string;
    orderId?: string | null;
    orderIds?: string[];
  }) {
    const { ecommerce } = this.subject.modules;
    const ids = [
      ...new Set([
        ...(task.orderIds ?? []),
        ...(task.orderId ? [task.orderId] : []),
      ]),
    ];
    const orders: {
      orderId: string;
      status: string;
      items: IOrderItemContext[];
    }[] = [];
    for (const orderId of ids) {
      try {
        await this.subject.ecommerceModuleOrderAssertAccess({
          subjectId: task.customerId,
          orderId,
        });
      } catch (error) {
        if ([403, 404].includes(getHttpErrorType(error).status)) {
          continue;
        }
        throw error;
      }
      const stores = await ecommerce.storesToOrders.find(criteria({ orderId }));
      if (
        !stores.length ||
        stores.some((link) => link.storeId !== task.storeId)
      ) {
        continue;
      }
      const [order, lines] = await Promise.all([
        ecommerce.order.findById({ id: orderId }),
        ecommerce.ordersToProducts.findSelection(criteria({ orderId })),
      ]);
      if (!order || order.variant === "hidden") {
        continue;
      }
      const productIds = [...new Set(lines.map((line) => line.productId))];
      const offerIds = [
        ...new Set(
          lines.flatMap((line) => (line.offerId ? [line.offerId] : [])),
        ),
      ];
      const [products, offers] = await Promise.all([
        productIds.length
          ? ecommerce.product.find(inIds("id", productIds))
          : [],
        offerIds.length
          ? ecommerce.storesToProducts.find(
              inIds("id", offerIds, { storeId: task.storeId }),
            )
          : [],
      ]);
      const items: IOrderItemContext[] = [];
      for (const line of lines) {
        const product = products.find(
          (candidate) => candidate.id === line.productId,
        );
        if (
          !product ||
          product.variant === "hidden" ||
          line.orderId !== orderId ||
          line.variant === "hidden"
        ) {
          continue;
        }
        const offer = offers.find(
          (candidate) =>
            candidate.id === line.offerId &&
            candidate.productId === product.id &&
            candidate.storeId === task.storeId,
        );
        items.push({
          product: product.title?.ru || product.title?.en || product.adminTitle,
          variant: offer?.configurationKey || undefined,
          quantity: line.quantity,
          description:
            product.shortDescription?.ru || product.shortDescription?.en,
        });
      }
      orders.push({ orderId, status: order.status, items });
    }
    return orders;
  }

  async find(
    props: IFindProps,
  ): Promise<ICustomerWorkOrderSummary | undefined> {
    const { subjectId, orderId, productId, offerId } = props;
    try {
      await this.subject.ecommerceModuleOrderAssertAccess({
        subjectId,
        orderId,
      });
    } catch (error) {
      const { status } = getHttpErrorType(error);
      if (status === 403 || status === 404) {
        return undefined;
      }
      throw error;
    }

    const ecommerce = this.subject.modules.ecommerce;
    const [order, lines] = await Promise.all([
      ecommerce.order.findById({ id: orderId }),
      ecommerce.ordersToProducts.findSelection(criteria({ orderId })),
    ]);
    if (!order) {
      return undefined;
    }

    const candidates = lines.filter(
      (line) =>
        line.orderId === orderId &&
        !line.parentLineId &&
        (!productId || line.productId === productId),
    );
    const exact = offerId
      ? candidates.filter((line) => line.offerId === offerId)
      : candidates;
    const only = candidates.length === 1 ? candidates[0] : undefined;
    const legacy = only && (!offerId || !only.offerId) ? only : undefined;
    const line = exact.length === 1 ? exact[0] : legacy;
    if (!line) {
      return undefined;
    }

    const product = await ecommerce.product.findById({ id: line.productId });
    if (!product || product.variant === "hidden") {
      return undefined;
    }
    const { id, slug, title, shortDescription, type } = product;
    const total = await this.total(orderId, order.type);
    return {
      product: { id, slug, title, shortDescription, type },
      quantity: line.quantity,
      offerId: line.offerId ?? undefined,
      total,
    };
  }

  async total(orderId: string, type: string) {
    const ecommerce = this.subject.modules.ecommerce;
    try {
      const work = await ecommerce.order.work?.findByOrder?.(orderId);
      if (isMeteredPaymentMode(work?.paymentMode)) {
        return await new WorkExpenses(this.subject).forOrder(work);
      }
      if (type === "history") {
        const [payments, resultPrice] = await Promise.all([
          ecommerce.ordersToBillingModulePaymentIntents.findSelection(
            criteria({ orderId }),
          ),
          ecommerce.order.work.resultPriceForOrder(orderId),
        ]);
        if (
          !resultPrice &&
          !payments.some((payment) => payment.purchaseSnapshot)
        ) {
          return undefined;
        }
      }
      const [totals, links] = await Promise.all([
        ecommerce.order.findByIdTotal({ id: orderId }),
        ecommerce.ordersToBillingModuleCurrencies.find(criteria({ orderId })),
      ]);
      const selected = [
        ...new Set(links.map((link) => link.billingModuleCurrencyId)),
      ];
      let currencyId =
        "fixedCurrencyId" in totals ? totals.fixedCurrencyId : undefined;
      if (!currencyId && selected.length === 1) {
        currencyId = selected[0];
      }
      if (
        !currencyId &&
        !selected.length &&
        totals.availableCurrencyIds.length === 1
      ) {
        currencyId = totals.availableCurrencyIds[0];
      }
      if (
        !currencyId ||
        !totals.availableCurrencyIds.includes(currencyId) ||
        totals.unpriced.length
      ) {
        return undefined;
      }
      const entries = totals.totals.filter(
        ({ billingModuleCurrency }) => billingModuleCurrency.id === currencyId,
      );
      const currency = entries[0]?.billingModuleCurrency;
      if (!currency) {
        return undefined;
      }
      return {
        amount: entries.reduce(
          (amount, entry) => addMoney(amount, entry.total),
          0,
        ),
        symbol: currency.symbol,
        precision: currencyPrecision(currency),
      };
    } catch (error) {
      const { status } = getHttpErrorType(error);
      if (status >= 500) {
        logger.warn("Could not read the order total", {
          orderId,
          status,
        });
      }
      return undefined;
    }
  }
}
