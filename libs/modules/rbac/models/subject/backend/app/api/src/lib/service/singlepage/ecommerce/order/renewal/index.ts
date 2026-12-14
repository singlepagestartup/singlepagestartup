import type { SubjectServiceDependencies } from "../../../index";
import type { Repository } from "../../../../../repository";
import type { IModel as IOrder } from "@sps/ecommerce/models/order/sdk/model";
import type { IModel as IPaymentLink } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/sdk/model";
import { intervalEnd } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/subscription-period/utils";
import { moneyMinorUnits } from "@sps/backend-utils";
import type { Service as Proceed } from "../proceed";
import { WalletRenewal } from "./wallet";

export interface IExecuteProps {
  subjectId: string;
  orderId: string;
  cancel?: boolean;
}
export interface IResult {
  orderId?: string;
  requiresConfirmation?: boolean;
}
export type IRenewal = (props: IExecuteProps) => Promise<IResult>;
interface IConstructorProps {
  repository: Pick<Repository, "withSubjectLock" | "withWalletLocks">;
  proceed: Pick<
    Proceed,
    "fulfillPaidOrderInTransaction" | "dispatchPaidEffects"
  >;
  service: SubjectServiceDependencies<
    | "ecommerceModuleOrderStripePayment"
    | "ecommerceModuleOrderAssertAccess"
    | "ecommerceModuleOrderRepeat"
    | "ecommerceOrderCheckout"
  >;
}

export class Service {
  constructor(private readonly dependencies: IConstructorProps) {}

  private get wallet() {
    return new WalletRenewal(this.dependencies);
  }

  walletStatus(props: { subjectId: string; source: IOrder; next?: IOrder }) {
    return this.wallet.status(props);
  }

  async cancelWalletRenewal(props: IExecuteProps) {
    const { repository, service } = this.dependencies;
    return repository.withSubjectLock(
      { subjectId: props.subjectId },
      async () => {
        const { order } = service.modules.ecommerce;
        await order.lockForLifecycle({ id: props.orderId });
        const source = await order.findById({ id: props.orderId });
        if (
          !source ||
          !(await this.wallet.findOwnedPayment(props.subjectId, source))
        ) {
          throw new Error(
            "Permission error. Wallet subscription is unavailable to the subject",
          );
        }
        if (
          !source.subscriptionRevokedAt &&
          ["delivering", "delivered", "expired"].includes(source.status)
        ) {
          const status =
            new Date(source.subscriptionPeriodEndsAt!).getTime() <= Date.now()
              ? "canceling"
              : "requested_cancelation";
          await order.update({ id: source.id, data: { status } });
        }
        await this.cancelSuccessors(props);
        return { orderId: source.id };
      },
    );
  }

  async execute(
    props: IExecuteProps,
    internal?: { skipProviderReconciliation?: boolean },
  ): Promise<IResult> {
    const { service } = this.dependencies;
    await service.ecommerceModuleOrderAssertAccess(props);
    if (props.cancel) {
      await this.cancelSuccessors(props);
      return {};
    }
    let source = (await service.modules.ecommerce.order.findById({
      id: props.orderId,
    })) as IOrder | null;
    if (
      !source ||
      source.type !== "history" ||
      !source.subscriptionPeriodInvoiceId ||
      !source.subscriptionPeriodEndsAt ||
      source.subscriptionRevokedAt ||
      ["requested_cancelation", "canceling", "canceled", "completed"].includes(
        source.status,
      )
    ) {
      return {};
    }
    const links =
      (await service.modules.ecommerce.order.ordersToBillingModulePaymentIntents.find(
        {
          params: {
            filters: {
              and: [{ column: "orderId", method: "eq", value: source.id }],
            },
          },
        },
      )) as IPaymentLink[];
    const anchorLinks =
      await service.modules.billing.paymentIntentsToInvoices.find({
        params: {
          filters: {
            and: [
              {
                column: "invoiceId",
                method: "eq",
                value: source.subscriptionPeriodInvoiceId,
              },
            ],
          },
        },
      });
    const ids = [
      ...new Set<string>(
        anchorLinks.map(
          (link: { paymentIntentId: string }) => link.paymentIntentId,
        ),
      ),
    ].filter((id) =>
      links.some((link) => link.billingModulePaymentIntentId === id),
    );
    if (ids.length !== 1) {
      throw new Error(
        "Conflict error. Subscription period payment is ambiguous",
      );
    }
    const intent = await service.modules.ecommerce.order.paymentIntent.findById(
      {
        id: ids[0],
      },
    );
    const invoice = await service.modules.billing.invoice.findById({
      id: source.subscriptionPeriodInvoiceId,
    });
    const snapshots = links
      .filter(
        (link) =>
          link.billingModulePaymentIntentId === ids[0] && link.purchaseSnapshot,
      )
      .map((link) => link.purchaseSnapshot!);
    if (intent?.status !== "succeeded" || invoice?.status !== "paid") {
      return {};
    }
    if (invoice.provider === "wallet") {
      const deadline = new Date(source.subscriptionPeriodEndsAt).getTime();
      if (
        !Number.isFinite(deadline) ||
        deadline > Date.now() + 24 * 60 * 60 * 1000
      ) {
        return {};
      }
      const { orderIds } = await service.ecommerceModuleOrderRepeat({
        subjectId: props.subjectId,
        orderId: source.id,
        mode: "next-period",
      });
      if (!orderIds[0]) {
        throw new Error(
          "Conflict error. Next subscription order was not prepared",
        );
      }
      return this.wallet.execute({
        source,
        orderId: orderIds[0],
        subjectId: props.subjectId,
      });
    }
    const providerContractId =
      intent.checkoutMetadata?.providerContractPaymentIntentId;
    const contractId =
      typeof providerContractId === "string" ? providerContractId : intent.id;
    const providerManagedRenewal =
      service.modules.ecommerce.order.paymentIntent.schedulesSubscriptionPayments(
        {
          provider: invoice.provider ?? "",
        },
      ) &&
      (intent.type === "subscription" ||
        typeof providerContractId === "string");
    if (
      providerManagedRenewal &&
      !source.subscriptionScheduledEndsAt &&
      !internal?.skipProviderReconciliation
    ) {
      await service.ecommerceModuleOrderStripePayment.reconcile({
        id: contractId,
      });
      source = (await service.modules.ecommerce.order.findById({
        id: props.orderId,
      })) as IOrder;
    }
    if (
      new Date(
        source.subscriptionScheduledEndsAt ?? source.subscriptionPeriodEndsAt!,
      ).getTime() >
      Date.now() + 24 * 60 * 60 * 1000
    ) {
      return {};
    }
    let result: { orderIds: string[] };
    try {
      result = await service.ecommerceModuleOrderRepeat({
        subjectId: props.subjectId,
        orderId: props.orderId,
        mode: "next-period",
      });
    } catch (error) {
      return this.rejectPreparation(error, source.id, providerManagedRenewal);
    }
    const orderId = result.orderIds[0];
    if (!orderId) {
      throw new Error(
        "Conflict error. Next subscription order was not prepared",
      );
    }
    const existing =
      await service.modules.ecommerce.order.ordersToBillingModulePaymentIntents.find(
        {
          params: {
            filters: {
              and: [{ column: "orderId", method: "eq", value: orderId }],
            },
          },
        },
      );
    if (existing.length) {
      const next = await service.modules.ecommerce.order.findById({
        id: orderId,
      });
      if (next?.subscriptionPeriodInvoiceId) {
        return { orderId };
      }
      if (providerManagedRenewal && !internal?.skipProviderReconciliation) {
        await service.ecommerceModuleOrderStripePayment.reconcile({
          id: contractId,
        });
      }
      return { orderId };
    }
    const lines = await service.modules.ecommerce.ordersToProducts.find({
      params: {
        filters: { and: [{ column: "orderId", method: "eq", value: orderId }] },
      },
    });
    const main = lines.find((line) => !line.parentLineId);
    const currencies =
      await service.modules.ecommerce.ordersToBillingModuleCurrencies.find({
        params: {
          filters: {
            and: [{ column: "orderId", method: "eq", value: orderId }],
          },
        },
      });
    const currencyId =
      snapshots[0]?.currencyId ?? currencies[0]?.billingModuleCurrencyId;
    if (!currencyId) {
      throw new Error(
        "Conflict error. Subscription currency requires reconciliation",
      );
    }
    if (!main) {
      return { orderId, requiresConfirmation: true };
    }
    let quote: { amount: string | null; issues: unknown[] };
    if (main.offerId) {
      const fulfillment =
        await service.modules.ecommerce.order.fulfillmentQuoteOptions({
          id: orderId,
        });
      const inputs = [
        {
          offerId: main.offerId,
          quantity: main.quantity,
          lineId: main.id,
          currencyId,
          destination: main.destination,
          services: lines
            .filter((line) => line.parentLineId === main.id)
            .map((line) => ({
              offerId: line.offerId!,
              quantity: line.quantity,
              lineId: line.id,
            })),
        },
      ];
      const quotes = await service.modules.ecommerce.storesToProducts.quoteMany(
        inputs,
        fulfillment,
      );
      quote = quotes[0];
    } else {
      const terms =
        await service.modules.ecommerce.order.findByIdCheckoutAttributesByCurrency(
          { id: orderId, billingModuleCurrencyId: currencyId },
        );
      const next = await service.modules.ecommerce.order.findById({
        id: orderId,
      });
      quote = {
        amount:
          terms.type === "subscription" &&
          terms.interval === next?.subscriptionSourceInterval
            ? String(terms.amount)
            : null,
        issues: [],
      };
    }
    const expected = snapshots.length
      ? snapshots
          .filter(
            (snapshot) =>
              snapshot.charge.role === "product" ||
              snapshot.charge.recurrence === "each",
          )
          .reduce(
            (sum, snapshot) =>
              sum + moneyMinorUnits(snapshot.amount ?? snapshot.charge.amount),
            0n,
          )
      : moneyMinorUnits(invoice.amount);
    if (
      !quote ||
      quote.amount === null ||
      quote.issues.length ||
      moneyMinorUnits(quote.amount) !== expected
    ) {
      if (providerManagedRenewal) {
        await service.modules.ecommerce.order.stopSubscriptionRenewal({
          id: source.id,
        });
      }
      return { orderId, requiresConfirmation: true };
    }
    const provider = invoice.provider;
    if (!provider) {
      throw new Error("Conflict error. Subscription provider is unavailable");
    }
    if (providerManagedRenewal && source.subscriptionScheduledEndsAt) {
      await this.dependencies.repository.withSubjectLock(
        { subjectId: props.subjectId },
        async () => {
          await service.modules.ecommerce.order.lockForLifecycle({
            id: orderId,
          });
          const next = await service.modules.ecommerce.order.findById({
            id: orderId,
          });
          if (!next) {
            throw new Error(
              "Conflict error. Next subscription period is unavailable",
            );
          }
          if (
            !next.subscriptionScheduledStartsAt &&
            !next.subscriptionPeriodInvoiceId
          ) {
            const startsAt = new Date(source!.subscriptionScheduledEndsAt!);
            await service.modules.ecommerce.order.configureNextPeriod({
              id: orderId,
              startsAt,
              endsAt: intervalEnd(startsAt, next.subscriptionSourceInterval!),
            });
          }
        },
      );
    }
    const email = intent.checkoutMetadata?.email;
    const account = intent.checkoutMetadata?.account;
    try {
      await service.ecommerceOrderCheckout(
        {
          id: props.subjectId,
          provider,
          email: typeof email === "string" ? email : undefined,
          account:
            typeof account === "string" || account === null
              ? account
              : undefined,
          ecommerceModule: { orders: [{ id: orderId }] },
        },
        providerManagedRenewal
          ? {
              deferProviderCheckout: true,
              providerContractPaymentIntentId: contractId,
            }
          : { manualSubscriptionPeriod: true },
      );
    } catch (error) {
      return this.rejectPreparation(error, source.id, providerManagedRenewal);
    }
    if (providerManagedRenewal && !internal?.skipProviderReconciliation) {
      await service.ecommerceModuleOrderStripePayment.reconcile({
        id: contractId,
      });
    }
    return { orderId };
  }

  private async rejectPreparation(
    error: unknown,
    sourceId: string,
    providerManagedRenewal: boolean,
  ): Promise<never> {
    const businessConflict =
      error instanceof Error &&
      (error.message ===
        "Conflict error. The original offer is closed to new orders" ||
        error.message.startsWith(
          "Conflict error. Next delivery is unavailable:",
        ) ||
        error.message.startsWith("Conflict error. Stock unavailable:") ||
        error.message.startsWith("Conflict error. Checkout quote changed:") ||
        error.message.startsWith("Conflict error. Checkout price changed:") ||
        error.message.startsWith(
          "Conflict error. Legacy subscription delivery requires reconciliation",
        ) ||
        error.message.startsWith(
          "Conflict error. Legacy physical subscription needs an offer",
        ));
    if (providerManagedRenewal && businessConflict) {
      await this.dependencies.service.modules.ecommerce.order.stopSubscriptionRenewal(
        { id: sourceId },
      );
    }
    throw error;
  }

  private async cancelSuccessors(props: IExecuteProps) {
    const { service, repository } = this.dependencies;
    await repository.withSubjectLock(
      { subjectId: props.subjectId },
      async () => {
        const queue = [props.orderId];
        const seen = new Set<string>();
        while (queue.length) {
          const sourceId = queue.shift()!;
          if (seen.has(sourceId)) {
            continue;
          }
          seen.add(sourceId);
          const children = (await service.modules.ecommerce.order.find({
            params: {
              filters: {
                and: [
                  {
                    column: "subscriptionSourceOrderId",
                    method: "eq",
                    value: sourceId,
                  },
                ],
              },
            },
          })) as IOrder[];
          for (const child of children) {
            await service.ecommerceModuleOrderAssertAccess({
              subjectId: props.subjectId,
              orderId: child.id,
            });
            await service.modules.ecommerce.order.lockForLifecycle({
              id: child.id,
            });
            queue.push(child.id);
            const current = (await service.modules.ecommerce.order.findById({
              id: child.id,
            })) as IOrder;
            if (current.subscriptionPeriodInvoiceId) {
              if (
                ![
                  "requested_cancelation",
                  "canceled",
                  "canceling",
                  "completed",
                  "expired",
                ].includes(current.status)
              ) {
                await service.modules.ecommerce.order.update({
                  id: current.id,
                  data: { ...current, status: "requested_cancelation" },
                });
              }
              continue;
            }
            const links =
              await service.modules.ecommerce.order.ordersToBillingModulePaymentIntents.find(
                {
                  params: {
                    filters: {
                      and: [
                        { column: "orderId", method: "eq", value: child.id },
                      ],
                    },
                  },
                },
              );
            const intentIds = [
              ...new Set<string>(
                links.map(
                  (link: { billingModulePaymentIntentId: string }) =>
                    link.billingModulePaymentIntentId,
                ),
              ),
            ];
            for (const id of intentIds) {
              const intent =
                await service.modules.ecommerce.order.paymentIntent.findById({
                  id,
                });
              if (
                intent &&
                !["succeeded", "requires_reconciliation"].includes(
                  intent.status,
                )
              ) {
                await service.modules.ecommerce.order.paymentIntent.failUnpaidIntent(
                  id,
                  intent.status,
                );
                await service.modules.ecommerce.order.paymentIntent.update({
                  id,
                  data: { status: "canceled" },
                });
                const invoiceLinks =
                  await service.modules.billing.paymentIntentsToInvoices.find({
                    params: {
                      filters: {
                        and: [
                          {
                            column: "paymentIntentId",
                            method: "eq",
                            value: id,
                          },
                        ],
                      },
                    },
                  });
                for (const link of invoiceLinks) {
                  const invoice =
                    await service.modules.billing.invoice.findById({
                      id: link.invoiceId,
                    });
                  if (invoice && ["open", "draft"].includes(invoice.status)) {
                    await service.modules.billing.invoice.update({
                      id: invoice.id,
                      data: { ...invoice, status: "void" },
                    });
                  }
                }
              }
            }
            await service.modules.ecommerce.order.update({
              id: child.id,
              data: { ...current, type: "history", status: "canceled" },
            });
          }
        }
      },
    );
  }
}
