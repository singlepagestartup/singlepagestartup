import { createModule } from "../module";
import { createModules } from "@sps/website-builder/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { PublicationNodeService } from "@sps/website-builder/backend/app/api/src/lib/publication-service";
import { Table } from "@sps/website-builder/models/buttons-array/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends PublicationNodeService<
  (typeof Table)["$inferSelect"]
> {
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }
}
