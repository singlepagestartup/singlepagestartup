import { createServices } from "@sps/website-builder/backend/app/api/src/lib/services";
import { createModule } from "../module";
import { createModules } from "@sps/website-builder/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService, withConsistencySnapshot } from "@sps/shared-backend-api";
import { Table } from "@sps/website-builder/models/widget/backend/repository/database";
import { type IWidgetMaterial } from "@sps/website-builder/models/widget/sdk/model";
import type { Repository } from "../../repository";
import { WidgetSlider } from "../startup/widget-slider";
import { WidgetMaterial } from "../startup/widget-material";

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

  async lockForEditing(widgetId: string) {
    const widget = await this.repository.lockById(widgetId);
    if (!widget) throw new Error("Not Found error. Widget not found");
    return widget;
  }

  get widgetSlider() {
    return new WidgetSlider(this.appAssembly.getOrCreate(createServices));
  }

  protected get articleComposition() {
    return new WidgetMaterial(
      this.modules.fileStorage.file,
      this.appAssembly.getOrCreate(createServices),
    );
  }

  widgetMaterial(widgetId: string): Promise<IWidgetMaterial | undefined> {
    return withConsistencySnapshot(async () => {
      const widget = await this.findById({ id: widgetId });
      if (!widget) {
        return undefined;
      }
      return this.articleComposition.find(widget.id);
    });
  }

  replaceWidgetMaterial(
    widgetId: string,
    material: IWidgetMaterial | null,
  ): Promise<void> {
    return this.repository.inTransaction(async () => {
      const widget = await this.lockForEditing(widgetId);
      await this.articleComposition.replace(widget.id, material);
    });
  }

  widgetRecordPaths(widgetId: string): Promise<string[]> {
    return withConsistencySnapshot(() =>
      this.articleComposition.recordPaths(widgetId),
    );
  }

  createArticleWidget({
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

  async removeArticleWidget(id: string) {
    return this.repository.inTransaction(async () => {
      await this.articleComposition.find(id);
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
