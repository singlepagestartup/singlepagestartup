import { createModule } from "../module";
import { createModules } from "@sps/website-builder/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { PublicationLinkService } from "@sps/website-builder/backend/app/api/src/lib/publication-service";
import { Table } from "@sps/website-builder/relations/features-to-buttons-arrays/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends PublicationLinkService<
  (typeof Table)["$inferSelect"]
> {
  protected readonly publicationParent = "featureId";
  protected readonly publicationChild = "buttonsArrayId";

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }
}
