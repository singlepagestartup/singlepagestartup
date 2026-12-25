import { createModule } from "../module";
import { createModules } from "@sps/billing/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { type Repository } from "../../repository";
import { injectFromBase, injectable } from "inversify";
import {
  CRUDService,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { Table } from "@sps/billing/relations/payment-intents-to-invoices/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  declare repository: Repository;

  async releaseUnpaidCheckout(
    paymentIntentId: string,
    invoiceId: string,
    rejectedProvider?: string,
  ) {
    await this.module.invoice.lockForSettlement(invoiceId);
    const links = await this.repository.lockInvoiceLinks(invoiceId);
    if (rejectedProvider !== undefined) {
      // Purging a temporary invoice must not cascade through another payment,
      // even when that payment is archived or its link has been hidden.
      if (
        links.length !== 1 ||
        links[0].deletedAt ||
        links[0].paymentIntentId !== paymentIntentId
      ) {
        throw new Error("Conflict error. The checkout invoice link changed");
      }
      // If the invoice has already been sent, release neither record even
      // when the payment handler catches the error and commits its transaction.
      return withConsistencyTransaction(this.repository.db, async () => {
        await this.purgeForMaintenance(links[0].id);
        await this.module.invoice.discardRejectedCheckout(
          invoiceId,
          rejectedProvider,
        );
      });
    }
    const invoice = await this.module.invoice.findById({ id: invoiceId });
    if (
      invoice?.variant !== "service-result" ||
      invoice.status !== "draft" ||
      invoice.provider !== null
    ) {
      throw new Error(
        "Conflict error. The service invoice has not been reopened",
      );
    }
    for (const link of links) {
      if (!link.deletedAt && link.paymentIntentId === paymentIntentId) {
        await this.purgeForMaintenance(link.id);
      }
    }
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }
}
