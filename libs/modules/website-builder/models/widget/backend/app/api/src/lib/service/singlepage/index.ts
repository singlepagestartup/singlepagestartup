import { createModule } from "../module";
import { createModules } from "@sps/website-builder/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/website-builder/models/widget/backend/repository/database";
import type { IPublicationMaterial } from "@sps/website-builder/models/widget/sdk/model";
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

  publicationRecordPaths(widgetId: string): Promise<string[]> {
    return this.repository.publicationRecordPaths(widgetId);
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

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }
}
