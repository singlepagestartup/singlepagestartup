import { createModules } from "@sps/billing/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService, consistencyContext } from "@sps/shared-backend-api";
import { Table } from "@sps/billing/models/invoice/backend/repository/database";
import { parseExactMonetaryAmount } from "@sps/backend-utils";
import type { Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  purchaseHistoryProjection(alias: string) {
    return this.selectProjection(alias, undefined, true);
  }

  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (record.provider === "wallet" || record.variant === "service-result") {
      throw new Error(
        "Permission error. Wallet checkout invoices are server managed",
      );
    }
    if (record.status === "paid") {
      throw new Error(
        "Conflict error. Paid invoices belong to the payment history",
      );
    }
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  declare repository: Repository;

  private normalizeAmount<T extends Record<string, unknown>>(data: T) {
    if (data.amount === undefined) {
      return { ...data };
    }
    return {
      ...data,
      amount: parseExactMonetaryAmount(data.amount as string | number),
    };
  }

  protected override insert(data: Record<string, unknown>) {
    if (data.variant === "service-result")
      throw new Error(
        "Permission error. Service invoices are issued by the work order",
      );
    if (data.provider === "wallet") {
      throw new Error(
        "Permission error. Only wallet checkout can issue its invoice",
      );
    }
    if (data.createdAt !== undefined) {
      throw new Error("Validation error. Invoice createdAt is server assigned");
    }
    return super.insert(this.normalizeAmount(data));
  }

  override async update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect>;
  }) {
    const invoice = await this.findById({ id: props.id });
    if (
      (invoice?.variant === "service-result" &&
        (!invoice.provider ||
          (props.data.variant !== undefined &&
            props.data.variant !== invoice.variant) ||
          (props.data.amount !== undefined &&
            parseExactMonetaryAmount(props.data.amount) !== invoice.amount) ||
          (props.data.provider !== undefined &&
            props.data.provider !== invoice.provider))) ||
      invoice?.provider === "wallet" ||
      props.data.provider === "wallet"
    ) {
      throw new Error(
        "Permission error. Wallet checkout invoices are server managed",
      );
    }
    const data = this.normalizeAmount(props.data);
    if (data.createdAt !== undefined) {
      if (
        !invoice ||
        data.createdAt == null ||
        new Date(data.createdAt).getTime() !==
          new Date(invoice.createdAt).getTime()
      ) {
        throw new Error("Validation error. Invoice createdAt is immutable");
      }
      delete data.createdAt;
    }
    return super.update({
      id: props.id,
      data,
    });
  }

  issueServiceInvoice(amount: string) {
    if (!consistencyContext.getStore()?.database)
      throw new Error(
        "Conflict error. The service invoice requires an order transaction",
      );
    return super.insert(
      this.normalizeAmount({
        variant: "service-result",
        provider: null,
        status: "draft",
        amount,
      }),
    );
  }

  async bindServiceInvoice(
    id: string,
    data: Omit<Partial<typeof Table.$inferSelect>, "amount"> & {
      amount: number | string;
    },
  ) {
    if (!data.provider)
      throw new Error("Validation error. A payment provider is required");
    const amount = parseExactMonetaryAmount(data.amount);
    const invoice = await this.repository.consumeFirstByField(
      "id",
      id,
      this.normalizeAmount(data),
      {
        and: [
          { column: "variant", method: "eq", value: "service-result" },
          { column: "status", method: "eq", value: "draft" },
          { column: "provider", method: "isNull", value: null },
          { column: "amount", method: "eq", value: amount },
        ],
      },
    );
    if (!invoice)
      throw new Error(
        "Conflict error. The issued service invoice is no longer available for this payment",
      );
    return invoice;
  }

  async discardRejectedCheckout(id: string, provider: string) {
    await this.lockForSettlement(id);
    const invoice = await this.findById({ id });
    if (
      !invoice ||
      invoice.variant !== "default" ||
      invoice.provider !== provider ||
      provider === "wallet" ||
      invoice.providerId ||
      invoice.paymentUrl ||
      !["open", "draft"].includes(invoice.status)
    ) {
      throw new Error("Conflict error. The invoice is not a rejected checkout");
    }
    await this.purgeForMaintenance(id);
  }

  async reopenServiceInvoice(id: string, provider: string, status: string) {
    return this.repository.consumeFirstByField(
      "id",
      id,
      {
        status: "draft",
        provider: null,
        providerId: null,
        paymentUrl: "",
        cancelUrl: "",
        successUrl: "",
      },
      {
        and: [
          { column: "variant", method: "eq", value: "service-result" },
          { column: "status", method: "eq", value: status },
          { column: "provider", method: "eq", value: provider },
        ],
      },
    );
  }

  walletAmount(id: string) {
    return this.repository.walletAmount(id);
  }

  createWalletInvoice(amount: string) {
    if (!consistencyContext.getStore()?.database) {
      throw new Error(
        "Conflict error. Wallet invoices require an owner transaction",
      );
    }
    return this.repository.insertWalletInvoice(amount);
  }

  updateWalletInvoice(id: string, receiptId: string | null) {
    if (!consistencyContext.getStore()?.database) {
      throw new Error(
        "Conflict error. Wallet invoices require an owner transaction",
      );
    }
    return this.repository.consumeFirstByField(
      "id",
      id,
      receiptId
        ? { status: "paid", providerId: receiptId }
        : { status: "canceled" },
      {
        and: [
          { column: "provider", method: "eq", value: "wallet" },
          { column: "status", method: "eq", value: "draft" },
        ],
      },
    );
  }

  lockForSettlement(id: string) {
    return this.repository.lockForSettlement(id);
  }

  async failOpenInvoice(id: string) {
    return this.repository.consumeFirstByField(
      "id",
      id,
      { status: "failed" },
      {
        and: [{ column: "status", method: "eq", value: "open" }],
      },
    );
  }
}
