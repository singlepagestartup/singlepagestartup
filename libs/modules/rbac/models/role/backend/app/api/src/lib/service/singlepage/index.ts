import { route as fileRoute } from "@sps/file-storage/models/file/sdk/model";
import type { Repository } from "../../repository";
import { createModule } from "../module";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/role/backend/repository/database";

import { Service as PublicResourceIdsService } from "../startup/public-resource-ids";
import type { IPublicResourceIdsParams } from "@sps/rbac/models/role/sdk/model";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  publicResourceIds(props: IPublicResourceIdsParams) {
    return new PublicResourceIdsService({
      activeIds: async (resource, ids) => {
        if (!ids.length) return [];
        if (resource === fileRoute) {
          const files = await this.modules.fileStorage.file.publicMetadata({
            params: {
              filters: {
                and: [{ column: "id", method: "inArray", value: ids }],
              },
            },
          });
          return files.map(({ id }) => id);
        }
        return (this.repository as Repository).activeIds(resource, ids);
      },
      permission: this.module.permission,
      rolesToPermissions: this.module.rolesToPermissions,
    }).execute(props);
  }
}
