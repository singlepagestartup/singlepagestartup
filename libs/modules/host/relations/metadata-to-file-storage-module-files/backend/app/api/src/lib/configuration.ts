import { route as recordRoute } from "@sps/host/relations/metadata-to-file-storage-module-files/sdk/model";
import {
  type IConfiguration,
  type ITransform,
  Configuration as ParentConfiguration,
} from "@sps/shared-backend-api";
import {
  Table,
  insertSchema,
  selectSchema,
  dataDirectory,
} from "@sps/host/relations/metadata-to-file-storage-module-files/backend/repository/database";
import { injectable } from "inversify";

@injectable()
export class Configuration
  extends ParentConfiguration
  implements IConfiguration
{
  constructor() {
    const endpoints: ITransform[] = [
      { field: "metadataId", module: "host", name: "metadata" },
      {
        field: "fileStorageModuleFileId",
        module: "file-storage",
        name: "file",
      },
    ].map(({ field, module, name }) => ({
      field,
      transform: ({ seeds, entity }) => {
        const model = seeds.find(
          (seed) =>
            seed.type === "model" &&
            seed.module === module &&
            seed.name === name,
        );
        const snapshotId = entity.dump[field];
        return (
          model?.seeds.find(({ dump }) => dump.id === snapshotId)?.new?.id ??
          snapshotId
        );
      },
    }));
    super({
      repository: {
        type: "database",
        recordRoute,
        Table: Table,
        insertSchema,
        selectSchema,
        dump: {
          active: true,
          type: "json",
          directory: dataDirectory,
        },
        seed: {
          active: true,
          module: "host",
          name: "metadata-to-file-storage-module-files",
          type: "relation",
          filters: endpoints.map(({ field, transform }) => ({
            column: field,
            method: "eq",
            value: transform,
          })),
          transformers: endpoints,
        },
      },
    });
  }
}
