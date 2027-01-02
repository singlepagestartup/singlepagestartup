import { createServices } from "@sps/website-builder/backend/app/api/src/lib/services";
import { createModule } from "../module";
import { createModules } from "@sps/website-builder/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService, withConsistencySnapshot } from "@sps/shared-backend-api";
import { Table } from "@sps/website-builder/models/widget/backend/repository/database";
import { type IPublicationMaterial } from "@sps/website-builder/models/widget/sdk/model";
import type { Repository } from "../../repository";
import { PublicationSlider } from "../startup/publication-slider";
import { PublicationMaterial } from "../startup/publication-material";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  declare repository: Repository;

  isExclusivePlacement(
    widgetId: string,
    owner?: { route: string; id: string },
  ) {
    return this.repository.isExclusivePlacement(widgetId, owner);
  }

  async lockForPublication(widgetId: string) {
    const widget = await this.repository.lockById(widgetId);
    if (!widget) throw new Error("Not Found error. Widget not found");
    return widget;
  }

  get publicationSlider() {
    return new PublicationSlider(this.appAssembly.getOrCreate(createServices));
  }

  protected get publicationComposition() {
    return new PublicationMaterial(
      this.modules.fileStorage.file,
      this.appAssembly.getOrCreate(createServices),
    );
  }

  publicationMaterial(
    widgetId: string,
  ): Promise<IPublicationMaterial | undefined> {
    return withConsistencySnapshot(async () => {
      const widget = await this.findById({ id: widgetId });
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
      const widget = await this.lockForPublication(widgetId);
      await this.publicationComposition.replace(widget.id, material);
    });
  }

  publicationRecordPaths(widgetId: string): Promise<string[]> {
    return withConsistencySnapshot(() =>
      this.publicationComposition.recordPaths(widgetId),
    );
  }

  createPublicationWidget({
    visibility,
    hasMaterial,
    title,
    subtitle,
    description,
  }: Pick<typeof Table.$inferInsert, "title" | "subtitle" | "description"> & {
    visibility?: "public" | "private";
    hasMaterial?: boolean;
  }) {
    return this.create({
      data: {
        title,
        ...(subtitle && { subtitle }),
        description,
        adminTitle: title?.ru || title?.en || undefined,
        variant:
          visibility === "public" && !hasMaterial
            ? "content-rich"
            : "content-protected-rich",
      },
    });
  }

  async removePublicationWidget(id: string) {
    return this.repository.inTransaction(async () => {
      await this.publicationComposition.find(id);
      await this.delete({ id, cascade: true });
    });
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }
}
