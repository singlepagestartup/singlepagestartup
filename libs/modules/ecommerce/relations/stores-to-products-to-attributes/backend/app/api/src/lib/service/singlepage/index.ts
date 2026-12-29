import { createModule } from "../module";
import { createModules } from "@sps/ecommerce/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/stores-to-products-to-attributes/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  publishBankPrice(storesToProductsId: string, attributeId: string) {
    return super.insert({
      storesToProductsId,
      attributeId,
      variant: "bank-price",
    });
  }

  purchaseHistoryProjection(alias: string) {
    return this.selectProjection(alias, undefined, true);
  }

  protected assertWritable(variant?: unknown) {
    if (variant === "bank-price") {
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

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }
}
