import { createModule } from "../module";
import { createModules } from "@sps/ecommerce/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/stores-to-products-to-attributes/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  private assertWritable(variant?: unknown) {
    if (variant === "bank-price") {
      throw new Error(
        "Conflict error. Currency and offer links of a published bank price are immutable",
      );
    }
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

  override async delete(props: { id: string }) {
    this.assertWritable((await this.findById(props))?.variant);
    return super.delete(props);
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }
}
