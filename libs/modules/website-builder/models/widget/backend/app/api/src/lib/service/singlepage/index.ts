import { createModule } from "../module";
import { createModules } from "@sps/website-builder/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/website-builder/models/widget/backend/repository/database";
import {
  protectedTextWidgetVariant,
  type IPublicationMaterial,
} from "@sps/website-builder/models/widget/sdk/model";
import type { Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  declare repository: Repository;

  findProtectedByIds(ids: string[]) {
    return this.repository.findProtectedByIds(ids);
  }

  publicationMaterial(
    widgetId: string,
  ): Promise<IPublicationMaterial | undefined> {
    return this.repository.publicationMaterial(widgetId);
  }

  replacePublicationMaterial(
    widgetId: string,
    material: IPublicationMaterial | null,
  ): Promise<void> {
    return this.repository.replacePublicationMaterial(widgetId, material);
  }

  listProtectedText(props: { search?: string; offset: number; limit: number }) {
    return this.repository.listProtectedText(props);
  }

  createProtectedText(
    data: Pick<typeof Table.$inferInsert, "title" | "description">,
  ) {
    return this.repository.createProtectedText(data);
  }

  updateProtectedText(
    id: string,
    data: Pick<typeof Table.$inferInsert, "title" | "description">,
    expectedUpdatedAt?: Date,
  ) {
    return this.repository.updateProtectedText(id, data, expectedUpdatedAt);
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
