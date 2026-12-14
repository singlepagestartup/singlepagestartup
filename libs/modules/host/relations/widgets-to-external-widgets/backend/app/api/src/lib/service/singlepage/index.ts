import { createModules } from "@sps/host/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { z } from "zod";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/host/relations/widgets-to-external-widgets/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  override populateLinks() {
    const modules = this.modules;
    const widgets = {
      analytic: modules.analytic.widget,
      billing: modules.billing.widget,
      blog: modules.blog.widget,
      crm: modules.crm.widget,
      ecommerce: modules.ecommerce.widget,
      "file-storage": modules.fileStorage.widget,
      notification: modules.notification.widget,
      rbac: modules.rbac.widget,
      social: modules.social.widget,
      startup: modules.startup.widget,
      "website-builder": modules.websiteBuilder.widget,
    };
    return [
      ...super.populateLinks(),
      ...Object.entries(widgets).map(([name, widget]) =>
        this.populateTarget(
          "externalWidgetId",
          widget,
          (row) =>
            row.externalModule === name &&
            z.uuid().safeParse(row.externalWidgetId).success,
        ),
      ),
    ];
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }
}
