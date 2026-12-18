import { route as recordRoute } from "@sps/host/relations/pages-to-file-storage-module-files/sdk/model";
import {
  Configuration as ParentConfiguration,
  type ISeedResult,
} from "@sps/shared-backend-api";
import {
  Table,
  insertSchema,
  selectSchema,
  dataDirectory,
} from "@sps/host/relations/pages-to-file-storage-module-files/backend/repository/database";
import { injectable } from "inversify";

function resolveModelId(
  seeds: ISeedResult[],
  module: string,
  name: string,
  snapshotId: string,
): string {
  const model = seeds.find(
    (seed) =>
      seed.module === module && seed.name === name && seed.type === "model",
  );
  return (
    model?.seeds.find(({ dump }) => dump.id === snapshotId)?.new?.id ??
    snapshotId
  );
}

@injectable()
export class Configuration extends ParentConfiguration {
  constructor() {
    super({
      repository: {
        type: "database",
        recordRoute,
        Table,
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
          name: "pages-to-file-storage-module-files",
          type: "relation",
          filters: [
            {
              column: "id",
              method: "eq",
              value: ({ entity }) => entity.dump.id,
            },
          ],
          transformers: [
            {
              field: "pageId",
              transform: ({ seeds, entity }) =>
                resolveModelId(seeds, "host", "page", entity.dump.pageId),
            },
            {
              field: "fileStorageModuleFileId",
              transform: ({ seeds, entity }) =>
                resolveModelId(
                  seeds,
                  "file-storage",
                  "file",
                  entity.dump.fileStorageModuleFileId,
                ),
            },
          ],
        },
      },
    });
  }
}
