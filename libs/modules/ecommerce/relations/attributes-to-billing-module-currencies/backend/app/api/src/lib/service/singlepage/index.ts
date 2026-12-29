import type { Repository } from "../../repository";
import { createModules } from "@sps/ecommerce/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/attributes-to-billing-module-currencies/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  publishBankPrice(
    attributeId: string,
    links: { billingModuleCurrencyId: string; variant: string }[],
  ) {
    return (this.repository as Repository).insertBankCurrencies(
      links.map((link) => ({ ...link, attributeId })),
    );
  }

  protected assertWritable(variant?: unknown) {
    if (variant === "bank-base-currency" || variant === "bank-quote-currency") {
      throw new Error(
        "Conflict error. Currency and offer links of a published bank price are immutable",
      );
    }
  }

  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    this.assertWritable(record.variant);
  }

  protected override insert(data: Record<string, unknown>) {
    this.assertWritable(data.variant);
    return super.insert(data);
  }

  override async update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect>;
  }) {
    this.assertWritable(props.data.variant);
    this.assertWritable((await this.findById({ id: props.id }))?.variant);
    return super.update(props);
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }
}
