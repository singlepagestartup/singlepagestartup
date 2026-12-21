import { createModule } from "../module";
import { createModules } from "@sps/website-builder/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  CRUDService,
  withConsistencySnapshot,
  withRecordCreationScope,
} from "@sps/shared-backend-api";
import { Table } from "@sps/website-builder/models/widget/backend/repository/database";
import {
  route,
  type IPublicationMaterial,
} from "@sps/website-builder/models/widget/sdk/model";
import type { Repository } from "../../repository";
import { PublicationMaterial } from "../startup/publication-material";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  declare repository: Repository;

  findProtectedByIds(ids: string[]) {
    return this.repository.findProtectedByIds(ids);
  }

  protected get publicationComposition() {
    return new PublicationMaterial(
      this.repository.publicationMaterials,
      this.modules.fileStorage.file,
    );
  }

  publicationMaterial(
    widgetId: string,
  ): Promise<IPublicationMaterial | undefined> {
    return withConsistencySnapshot(async () => {
      const [widget] = await this.findProtectedByIds([widgetId]);
      if (!widget) {
        return undefined;
      }
      return this.publicationComposition.find(widget.id);
    });
  }

  replacePublicationMaterial(
    widgetId: string,
    material: IPublicationMaterial | null,
  ): Promise<void> {
    return this.repository.inTransaction(async () => {
      const widget = await this.repository.lockProtectedText(widgetId);
      if (!widget) {
        throw new Error("Not Found error. Protected Widget not found");
      }
      await this.publicationComposition.replace(widget.id, material);
    });
  }

  publicationRecordPaths(widgetId: string): Promise<string[]> {
    return withConsistencySnapshot(() =>
      this.publicationComposition.recordPaths(widgetId),
    );
  }

  createProtectedText(
    data: Pick<typeof Table.$inferInsert, "title" | "description">,
  ) {
    return withRecordCreationScope(route, false, () =>
      this.repository.createProtectedText(data),
    );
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
