import { createModule } from "../module";
import { createModules } from "@sps/website-builder/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { WidgetLinkService } from "@sps/website-builder/backend/app/api/src/lib/widget-service";
import { Table } from "@sps/website-builder/relations/buttons-arrays-to-buttons/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends WidgetLinkService<(typeof Table)["$inferSelect"]> {
  protected readonly widgetParent = "buttonsArrayId";
  protected readonly widgetChild = "buttonId";

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }
}
