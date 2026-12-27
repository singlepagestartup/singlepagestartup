import type { SubjectServiceDependencies } from "../../../index";
import type { Repository } from "../../../../../repository";
import type { IModel as IOrder } from "@sps/ecommerce/models/order/sdk/model";
import type { IPaymentAllocationSelection as IPaymentLink } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/sdk/model";
import { intervalEnd } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/subscription-period/utils";
import { moneyMinorUnits } from "@sps/backend-utils";
import type { Service as Proceed } from "../proceed";
import { WalletRenewal } from "../../../../startup/ecommerce/order/renewal/wallet";

const renewableStatuses = ["delivering", "delivered", "expired"];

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
type IPaymentIntent = NonNullable<
  Awaited<
    ReturnType<
      SubjectServiceDependencies["modules"]["ecommerce"]["order"]["paymentIntent"]["findById"]
    >
  >
>;
interface IConstructorProps {
  repository: Pick<Repository, "withSubjectLock" | "withWalletLocks">;
  proceed: Pick<
    Proceed,
    "fulfillPaidOrderInTransaction" | "dispatchPaidEffects"
  >;
  service: SubjectServiceDependencies<
    | "findById"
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

  async canCancelLocalRenewal(subjectId: string, source: IOrder) {
    return (
      !source.subscriptionRevokedAt &&
      renewableStatuses.includes(source.status) &&
      (await this.isLocallyRenewed(subjectId, source))
    );
  }

  private providerSchedulesRenewal(
    intent: IPaymentIntent,
    provider?: string | null,
  ) {
    if (!provider) {
      return false;
    }
    return (
      this.dependencies.service.modules.ecommerce.order.paymentIntent.schedulesSubscriptionPayments(
        { provider },
      ) &&
      (intent.type === "subscription" ||
        typeof intent.checkoutMetadata?.providerContractPaymentIntentId ===
          "string")
    );
  }

  private async periodPayment(source: IOrder) {
    if (!source.subscriptionPeriodInvoiceId) {
      return;
    }
    const { ecommerce, billing } = this.dependencies.service.modules;
    const invoiceId = source.subscriptionPeriodInvoiceId;
    const [orderLinks, invoiceLinks] = await Promise.all([
      this.paymentLinks(source.id),
      billing.paymentIntentsToInvoices.find({
        params: {
          filters: {
            and: [{ column: "invoiceId", method: "eq", value: invoiceId }],
          },
        },
      }),
    ]);
    const orderIntentIds = new Set(
      orderLinks.map((link) => link.billingModulePaymentIntentId),
    );
    const anchorIntentIds = new Set(
      invoiceLinks
        .map((link) => link.paymentIntentId)
        .filter((id) => orderIntentIds.has(id)),
    );
    const [intentId] = anchorIntentIds;
    if (anchorIntentIds.size !== 1 || !intentId) {
      return;
    }
    const [intent, invoice] = await Promise.all([
      ecommerce.order.paymentIntent.findById({ id: intentId }),
      billing.invoice.findById({ id: invoiceId }),
    ]);
    return {
      intent,
      invoice,
      links: orderLinks.filter(
        (link) => link.billingModulePaymentIntentId === intentId,
      ),
    };
  }

  private paymentLinks(orderId: string): Promise<IPaymentLink[]> {
    return this.dependencies.service.modules.ecommerce.order.ordersToBillingModulePaymentIntents.findSelection(
      {
        params: {
          filters: {
            and: [{ column: "orderId", method: "eq", value: orderId }],
          },
        },
      },
    );
  }

  private async isSoleOwner(subjectId: string, orderId: string) {
    const owners =
      await this.dependencies.service.module.subjectsToEcommerceModuleOrders.find(
        {
          params: {
            filters: {
              and: [
                {
                  column: "ecommerceModuleOrderId",
                  method: "eq",
                  value: orderId,
                },
              ],
            },
          },
        },
      );
    return (
      owners.length > 0 &&
      owners.every(
        (owner) =>
          owner.ecommerceModuleOrderId === orderId &&
          owner.subjectId === subjectId,
      )
    );
  }

  private async isLocallyRenewed(subjectId: string, source: IOrder) {
    if (
      source.type !== "history" ||
      !source.subscriptionPeriodInvoiceId ||
      !source.subscriptionPeriodEndsAt ||
      !(await this.isSoleOwner(subjectId, source.id))
    ) {
      return false;
    }
    const period = await this.periodPayment(source);
    return Boolean(
      period?.intent?.status === "succeeded" &&
      period.invoice?.status === "paid" &&
      period.invoice.provider &&
      period.invoice.provider !== "wallet" &&
      this.dependencies.service.modules.ecommerce.order.paymentIntent.settlesRenewalOnCheckout(
        {
          provider: period.invoice.provider,
        },
      ) &&
      !this.providerSchedulesRenewal(period.intent, period.invoice.provider),
    );
  }

  async cancelRenewal(props: IExecuteProps) {
    const { repository, service } = this.dependencies;
    return repository.withSubjectLock(
      { subjectId: props.subjectId },
      async () => {
        const { order } = service.modules.ecommerce;
        await order.lockForLifecycle({ id: props.orderId });
        const source = await order.findById({ id: props.orderId });
        if (!source) {
          throw new Error(
            "Permission error. Subscription renewal is unavailable to the subject",
          );
        }
        const walletPayment = await this.wallet.findOwnedPayment(
          props.subjectId,
          source,
        );
        const locallyRenewed =
          !walletPayment &&
          (await this.isLocallyRenewed(props.subjectId, source));
        if (!walletPayment && !locallyRenewed) {
          throw new Error(
            "Permission error. Subscription renewal is unavailable to the subject",
          );
        }
        if (
          locallyRenewed &&
          (source.subscriptionRevokedAt ||
            ![
              ...renewableStatuses,
              "requested_cancelation",
              "canceling",
              "canceled",
            ].includes(source.status))
        ) {
          throw new Error(
            "Conflict error. Subscription renewal is no longer available",
          );
        }
        if (
          !source.subscriptionRevokedAt &&
          renewableStatuses.includes(source.status)
        ) {
          const status =
            new Date(source.subscriptionPeriodEndsAt!).getTime() <= Date.now()
              ? "canceling"
              : "requested_cancelation";
          await order.update({ id: source.id, data: { status } });
        }
        await this.cancelSuccessors(props, locallyRenewed);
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
    let source: IOrder | null = await service.modules.ecommerce.order.findById({
      id: props.orderId,
    });
    if (props.cancel) {
      const locallyRenewed =
        !!source && (await this.isLocallyRenewed(props.subjectId, source));
      await this.cancelSuccessors(props, locallyRenewed);
      return {};
    }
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
    const period = await this.periodPayment(source);
    if (!period) {
      throw new Error(
        "Conflict error. Subscription period payment is ambiguous",
      );
    }
    const { intent, invoice, links } = period;
    if (intent?.status !== "succeeded" || invoice?.status !== "paid") {
      return {};
    }
    const snapshots = links.flatMap((link) =>
      link.purchaseSnapshot ? [link.purchaseSnapshot] : [],
    );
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
    const providerManagedRenewal = this.providerSchedulesRenewal(
      intent,
      invoice.provider,
    );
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
      await service.modules.ecommerce.order.ordersToBillingModulePaymentIntents.findSelection(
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
    const lines =
      await service.modules.ecommerce.ordersToProducts.findSelection({
        params: {
          filters: {
            and: [{ column: "orderId", method: "eq", value: orderId }],
          },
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

  private async cancelSuccessors(
    props: IExecuteProps,
    locallyRenewed: boolean,
  ) {
    const { service, repository } = this.dependencies;
    const { order } = service.modules.ecommerce;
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
          const children = await order.find({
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
          });
          for (const child of children) {
            if (!locallyRenewed) {
              await service.ecommerceModuleOrderAssertAccess({
                subjectId: props.subjectId,
                orderId: child.id,
              });
            }
            await order.lockForLifecycle({ id: child.id });
            const current = await order.findById({ id: child.id });
            if (!current || current.subscriptionSourceOrderId !== sourceId) {
              continue;
            }
            if (
              locallyRenewed &&
              !(await this.isSoleOwner(props.subjectId, child.id))
            ) {
              continue;
            }
            if (current.subscriptionPeriodInvoiceId) {
              if (
                locallyRenewed &&
                !(await this.isLocallyRenewed(props.subjectId, current))
              ) {
                continue;
              }
              queue.push(child.id);
              if (locallyRenewed && current.status === "expired") {
                await order.update({
                  id: current.id,
                  data: { status: "canceling" },
                });
              } else if (
                ![
                  "requested_cancelation",
                  "canceled",
                  "canceling",
                  "completed",
                  "expired",
                ].includes(current.status)
              ) {
                await order.update({
                  id: current.id,
                  data: { status: "requested_cancelation" },
                });
              }
              continue;
            }
            const links = await this.paymentLinks(child.id);
            const intentIds = [
              ...new Set(
                links.map((link) => link.billingModulePaymentIntentId),
              ),
            ];
            const cancel = () =>
              this.cancelUnpaidSuccessor(current, intentIds, locallyRenewed);
            const canceled =
              locallyRenewed && intentIds.length
                ? await order.paymentIntent.withPaymentIntentLocks(
                    intentIds,
                    cancel,
                  )
                : await cancel();
            if (canceled) {
              queue.push(child.id);
            }
          }
        }
      },
    );
  }

  private async cancelUnpaidSuccessor(
    order: IOrder,
    intentIds: string[],
    locallyRenewed: boolean,
  ) {
    const { ecommerce, billing } = this.dependencies.service.modules;
    const { paymentIntent } = ecommerce.order;
    const intents = await Promise.all(
      intentIds.map((id) => paymentIntent.findById({ id })),
    );
    if (
      locallyRenewed &&
      intents.some(
        (intent) =>
          !intent ||
          !intent.checkoutProvider ||
          !paymentIntent.settlesRenewalOnCheckout({
            provider: intent.checkoutProvider,
          }) ||
          this.providerSchedulesRenewal(intent, intent.checkoutProvider),
      )
    ) {
      return false;
    }
    if (
      locallyRenewed &&
      intents.some(
        (intent) =>
          intent &&
          (["succeeded", "requires_reconciliation"].includes(intent.status) ||
            (intent.checkoutDispatchState === "dispatching" &&
              !["failed", "canceled"].includes(intent.status))),
      )
    ) {
      throw new Error(
        "Conflict error. The next subscription payment is being reconciled",
      );
    }
    for (const intent of intents) {
      if (
        !intent ||
        ["succeeded", "requires_reconciliation"].includes(intent.status)
      ) {
        continue;
      }
      if (intent.status !== "canceled") {
        await paymentIntent.failUnpaidIntent(intent.id, intent.status);
        await paymentIntent.update({
          id: intent.id,
          data: { status: "canceled" },
        });
      }
      const invoiceLinks = await billing.paymentIntentsToInvoices.find({
        params: {
          filters: {
            and: [
              { column: "paymentIntentId", method: "eq", value: intent.id },
            ],
          },
        },
      });
      for (const link of invoiceLinks) {
        const invoice = await billing.invoice.findById({ id: link.invoiceId });
        if (invoice && ["open", "draft"].includes(invoice.status)) {
          await billing.invoice.update({
            id: invoice.id,
            data: { status: "void" },
          });
        }
      }
    }
    if (order.type !== "history" || order.status !== "canceled") {
      await ecommerce.order.update({
        id: order.id,
        data: { type: "history", status: "canceled" },
      });
    }
    return true;
  }
}
