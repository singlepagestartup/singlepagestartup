import { createModules } from "@sps/website-builder/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { WidgetLinkService } from "@sps/website-builder/backend/app/api/src/lib/widget-service";
import { Table } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends WidgetLinkService<(typeof Table)["$inferSelect"]> {
  protected override readonly widgetDescription = "description";
  protected readonly widgetParent = "widgetId";
  protected readonly widgetChild = "fileStorageModuleFileId";

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }
}
