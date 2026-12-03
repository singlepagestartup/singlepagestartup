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
    if (invoice?.provider === "wallet" || props.data.provider === "wallet") {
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

  override async delete(props: { id: string }) {
    const invoice = await this.findById({ id: props.id });
    if (invoice?.provider === "wallet") {
      throw new Error(
        "Permission error. Wallet checkout invoices are server managed",
      );
    }
    return super.delete(props);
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
