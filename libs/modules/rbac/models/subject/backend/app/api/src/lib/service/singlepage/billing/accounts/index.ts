import type {
  IWalletCommand,
  IAccountQuote,
} from "@sps/rbac/models/subject/sdk/model";
import type { IBankQuote } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type { Service as Proceed } from "../../ecommerce/order/proceed";
import { AccountOverview } from "./overview";
import { WalletAccess, type AccountServices } from "./access";
import { AccountOrders } from "./orders";

export class WalletAccounts {
  private readonly access: WalletAccess;
  private readonly overview: AccountOverview;
  private readonly orders: AccountOrders;
  constructor(
    private readonly subject: AccountServices,
    proceed: Pick<
      Proceed,
      "fulfillPaidOrderInTransaction" | "dispatchPaidEffects"
    >,
  ) {
    this.access = new WalletAccess(subject);
    this.overview = new AccountOverview(subject);
    this.orders = new AccountOrders(subject, this.access, proceed);
  }
  async read(id: string, token?: string) {
    return this.overview.read(await this.access.principal(id, token));
  }
  async execute(
    id: string,
    token: string | undefined,
    command: IWalletCommand,
  ) {
    const actorId = await this.access.principal(id, token);
    const { billing, ecommerce } = this.subject.modules;
    const ownership = this.subject.module.subjectsToBillingModuleWallets;
    const assignments = ecommerce.storesToBillingModuleWallets;
    const bank = ecommerce.storesToProducts.bank;
    switch (command.operation) {
      case "create":
        return this.subject.repository.withWalletLocks(
          ["owner:" + actorId],
          async () => {
            let walletId: string;
            if (!(await ownership.defaultWallet(actorId))) {
              walletId = await ownership.ensureDefaultWallet(actorId);
              const owner = await this.access.wallet(actorId, walletId, true);
              await ownership.update({
                id: owner.id,
                data: { title: command.title },
              });
            } else {
              const wallet = await billing.wallet.create({
                data: { variant: "default" },
              });
              walletId = wallet.id;
              await ownership.create({
                data: {
                  title: command.title,
                  subjectId: actorId,
                  billingModuleWalletId: walletId,
                  variant: "secondary",
                },
              });
            }
            await billing.wallet.updateCurrencyPolicy(
              walletId,
              command.mode,
              command.currencyIds,
            );
            return { id: walletId };
          },
        );
      case "policy":
        return this.subject.repository.withWalletLocks(
          [command.walletId],
          async () => {
            await this.access.wallet(actorId, command.walletId, true);
            await billing.wallet.updateCurrencyPolicy(
              command.walletId,
              command.mode,
              command.currencyIds,
            );
            return { id: command.walletId };
          },
        );
      case "delegate":
        return this.subject.repository.withWalletLocks(
          [command.walletId],
          async () => {
            const owner = await this.access.wallet(
              actorId,
              command.walletId,
              true,
            );
            if (
              actorId === command.subjectId ||
              !(await this.subject.findById({ id: command.subjectId }))
            )
              throw new Error(
                "Validation error. Choose another existing subject",
              );
            const delegates = new Set(owner.delegateIds);
            if (command.granted) delegates.add(command.subjectId);
            else delegates.delete(command.subjectId);
            await ownership.update({
              id: owner.id,
              data: { delegateIds: [...delegates].sort() },
            });
            return { id: command.walletId };
          },
        );
      case "assign":
        return this.subject.repository.withWalletLocks(
          [command.walletId],
          async () => {
            const owner = await this.access.wallet(
              actorId,
              command.walletId,
              true,
            );
            if (command.role === "servicing") {
              if (!(await bank.servicingStoreIds(command.storeId)).length) {
                throw new Error(
                  "Validation error. Choose a bank with a published service",
                );
              }
            } else {
              await this.access.store(actorId, command.storeId);
              const wallet = await billing.wallet.findById({
                id: command.walletId,
              });
              if (
                !command.currencyId ||
                !wallet?.allowedCurrencyIds?.includes(command.currencyId)
              )
                throw new Error(
                  "Validation error. Select a supported wallet currency",
                );
            }
            const { id } = await assignments.assign({
              storeId: command.storeId,
              walletId: command.walletId,
              ownerId: owner.subjectId,
              role: command.role,
              currencyId: command.currencyId,
            });
            return { id };
          },
        );
      case "endAssignment":
        return this.subject.repository.withWalletLocks(
          [command.walletId],
          async () => {
            const row = await assignments.findById({ id: command.id });
            if (
              !row ||
              row.storeId !== command.storeId ||
              row.walletId !== command.walletId
            )
              throw new Error("Permission error. Assignment unavailable");
            if (row.role === "servicing")
              await this.access.wallet(actorId, row.walletId, true);
            else await this.access.store(actorId, row.storeId);
            await assignments.endAssignment({ id: row.id });
            return { id: row.id };
          },
        );
      case "history": {
        await this.access.wallet(actorId, command.walletId);
        return this.overview.history(
          new Set([command.walletId]),
          command.before,
          command.limit,
        );
      }
      case "storeAccounts": {
        await this.access.store(actorId, command.storeId);
        return (await assignments.current({ storeId: command.storeId }))
          .filter((row) => row.role !== "servicing")
          .map(({ id, storeId, walletId, role, currencyId }) => ({
            id,
            storeId,
            walletId,
            role,
            currencyId,
          }));
      }
      case "publish": {
        await this.access.store(actorId, command.storeId);
        const { operation, bid, ask, ...terms } = command;
        const row = await bank.publish({
          ...terms,
          actorId,
          bid: bid ?? undefined,
          ask: ask ?? undefined,
        });
        return { id: row.id };
      }
      case "priceHistory": {
        if (
          command.from &&
          command.to &&
          Date.parse(command.from) >= Date.parse(command.to)
        ) {
          throw new Error(
            "Validation error. The price-history period must end after it starts",
          );
        }
        return this.overview.offers(
          await bank.history({
            storeId: command.storeId,
            offerId: command.offerId,
            at: command.at,
            from: command.from,
            to: command.to,
            limit: command.limit,
          }),
        );
      }
      case "quote": {
        if (command.payoutStoreId) {
          await this.access.store(actorId, command.payoutStoreId);
        }
        const owner = await this.access.wallet(actorId, command.walletId);
        const payee = await ownership.forWallet(command.recipientWalletId);
        if (!payee)
          throw new Error("Validation error. Recipient account is unavailable");
        const q = await bank.quote({
          actorId,
          payoutStoreId: command.payoutStoreId,
          senderId: owner.subjectId,
          recipientId: payee.subjectId,
          senderWalletId: command.walletId,
          recipientWalletId: command.recipientWalletId,
          operationType: command.kind,
          currencyId: command.currencyId,
          targetCurrencyId: command.targetCurrencyId,
          quantity: command.quantity,
          mode: command.mode,
          purpose: command.purpose,
          offerId: command.offerId,
        });
        return this.quoteView(q);
      }
      case "confirm":
        return this.subject.repository.withWalletLocks(
          [command.walletId],
          async () => {
            const owner = await this.access.wallet(actorId, command.walletId);
            const result = await bank.confirm(
              {
                actorId,
                quoteId: command.quoteId,
                operationKey: command.operationKey,
              },
              {
                authorize: async (q) => {
                  if (q.payoutStoreId) {
                    await this.access.store(actorId, q.payoutStoreId);
                  }
                  if (
                    q.senderWalletId !== owner.billingModuleWalletId ||
                    q.senderId !== owner.subjectId
                  )
                    throw new Error(
                      "Permission error. Quote belongs to another account",
                    );
                },
                onExchangeOrder: async (orderId) => {
                  await this.subject.module.subjectsToEcommerceModuleOrders.create(
                    {
                      data: {
                        subjectId: owner.subjectId,
                        ecommerceModuleOrderId: orderId,
                      },
                    },
                  );
                },
              },
            );
            return {
              receiptId: result.receipt.id,
              orderId: result.orderId ?? undefined,
            };
          },
        );
      case "checkoutOptions":
      case "preparePayment":
      case "pay":
      case "refund":
      case "orderPayments":
      case "allocate":
        return this.orders.execute(actorId, command);
      case "storePairs": {
        await this.access.store(actorId, command.storeId);
        const pairs = await billing.currency.currencyPairs();
        return pairs.map(({ id, baseCurrencyId, quoteCurrencyId }) => ({
          id,
          baseCurrencyId,
          quoteCurrencyId,
        }));
      }
      case "rateSources": {
        await this.access.administrator(actorId);
        const pairs = await billing.currency.currencyPairs();
        return (
          await Promise.all(
            pairs.map((p) => billing.currency.rateSourcesForPair(p.id)),
          )
        )
          .flat()
          .map(
            ({
              id,
              pairId,
              baseCurrencyId,
              quoteCurrencyId,
              provider,
              enabled,
              intervalSeconds,
              through,
              pendingThrough,
            }) => ({
              id,
              pairId,
              baseCurrencyId,
              quoteCurrencyId,
              provider,
              enabled,
              intervalSeconds,
              through: through?.toISOString() ?? null,
              pendingThrough: pendingThrough?.toISOString() ?? null,
            }),
          );
      }
      case "rateSource": {
        await this.access.administrator(actorId);
        const { operation, ...settings } = command;
        const row = await billing.currency.configureRateSource(settings);
        return { id: row.id };
      }
      case "refreshSource": {
        await this.access.administrator(actorId);
        await billing.currency.refreshRateSource(
          command.sourceId,
          command.range
            ? {
                from: new Date(command.range.from),
                to: new Date(command.range.to),
              }
            : undefined,
        );
        return { id: command.sourceId };
      }
      case "candles":
        return billing.currency.dailyCandles({
          ...command,
          from: new Date(command.from),
          to: new Date(command.to),
        });
    }
  }

  private quoteView(q: IBankQuote): IAccountQuote {
    return {
      id: q.id,
      storeId: q.storeId,
      versionId: q.versionId,
      expiresAt: q.expiresAt,
      quantity: q.quantity,
      mode: q.mode,
      sourceAmount: q.sourceAmount,
      targetAmount: q.targetAmount,
      sourcePrecision: q.sourcePrecision,
      targetPrecision: q.targetPrecision,
      offerId: q.offerId,
      sku: q.sku,
      sourceObservationId: q.sourceObservationId,
      rate: q.rate,
      side: q.side,
      debit: { currencyId: q.currencyId, amount: q.debit },
      credit: { currencyId: q.targetCurrencyId, amount: q.credit },
      fees: q.charges.map((fee) => ({
        amount: fee.amount,
        currencyId: fee.currencyId,
        payer: fee.payer,
        formula: fee.formula,
        quantity: fee.quantity,
        refundable: fee.refundable,
        recipientStoreId: fee.recipientStoreId ?? q.storeId,
        offerId: fee.offerId ?? q.offerId,
        recipientWalletId: fee.recipientWalletId,
      })),
    };
  }
}
