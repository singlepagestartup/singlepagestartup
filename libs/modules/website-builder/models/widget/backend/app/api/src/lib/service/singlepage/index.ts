import { createModule } from "../module";
import { createModules } from "@sps/website-builder/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/website-builder/models/widget/backend/repository/database";
import { protectedTextWidgetVariant } from "@sps/website-builder/models/widget/sdk/model";
import type { IProtectedWidgetGuard, Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  declare repository: Repository;

  configureProtectedWidgetGuard(guard: IProtectedWidgetGuard) {
    this.repository.protectedWidgetGuard = guard;
  }

  findProtectedByIds(ids: string[]) {
    return this.repository.findProtectedByIds(ids);
  }

  createProtectedText(
    data: Pick<typeof Table.$inferInsert, "title" | "description">,
  ) {
    return this.repository.createProtectedText(data);
  }

  updateProtectedText(
    id: string,
    data: Pick<typeof Table.$inferInsert, "title" | "description">,
  ) {
    return this.repository.updateProtectedText(id, data);
  }

  markProtectedText(ids: string[]) {
    return this.repository.markProtectedText(ids);
  }

  protected override insert(data: Record<string, unknown>) {
    if (data.variant === protectedTextWidgetVariant) {
      throw new Error(
        "Validation error. Create protected Widgets through the owning placement",
      );
    }
    return super.insert(data);
  }

  override async update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect>;
  }) {
    if (props.data.variant === protectedTextWidgetVariant) {
      throw new Error(
        "Validation error. Update protected Widgets through the owning placement",
      );
    }
    return super.update(props);
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }
}
