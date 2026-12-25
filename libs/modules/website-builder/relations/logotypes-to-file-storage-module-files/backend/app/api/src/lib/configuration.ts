import { publicationPrivateMaterialVariant } from "@sps/shared-utils";
import { route as recordRoute } from "@sps/website-builder/relations/logotypes-to-file-storage-module-files/sdk/model";
import { Configuration as ParentConfiguration } from "@sps/shared-backend-api";
import {
  Table,
  insertSchema,
  selectSchema,
  dataDirectory,
} from "@sps/website-builder/relations/logotypes-to-file-storage-module-files/backend/repository/database";
import { injectable } from "inversify";

@injectable()
export class Configuration extends ParentConfiguration {
  constructor() {
    super({
      repository: {
        type: "database",
        cascade: {
          owner: "logotypeId",
          child: "fileStorageModuleFileId",
          mode: "link",
          variants: [publicationPrivateMaterialVariant],
        },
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
          module: "website-builder",
          name: "logotypes-to-file-storage-module-files",
          type: "relation",
          filters: [
            {
              column: "logotypeId",
              method: "eq",
              value: (data) => {
                const logotypeSeed = data.seeds.find(
                  (seed) =>
                    seed.name === "logotype" &&
                    seed.type === "model" &&
                    seed.module === "website-builder",
                );

                const logotypeEntity = logotypeSeed?.seeds.find(
                  (seed) => seed.dump.id === data.entity.dump.logotypeId,
                );

                return logotypeEntity?.new?.id || data.entity.dump.logotypeId;
              },
            },
            {
              column: "fileStorageModuleFileId",
              method: "eq",
              value: (data) => {
                const fileSeed = data.seeds.find(
                  (seed) =>
                    seed.name === "file" &&
                    seed.type === "model" &&
                    seed.module === "file-storage",
                );

                const fileEntity = fileSeed?.seeds.find(
                  (seed) =>
                    seed.dump.id === data.entity.dump.fileStorageModuleFileId,
                );

                return (
                  fileEntity?.new?.id ||
                  data.entity.dump.fileStorageModuleFileId
                );
              },
            },
          ],
          transformers: [
            {
              field: "logotypeId",
              transform: (data) => {
                const relationEntites = data.seeds
                  .find(
                    (seed) =>
                      seed.name === "logotype" &&
                      seed.type === "model" &&
                      seed.module === "website-builder",
                  )
                  ?.seeds?.filter(
                    (seed) => seed.dump.id === data.entity.dump.logotypeId,
                  );

                return relationEntites?.[0].new.id;
              },
            },
            {
              field: "fileStorageModuleFileId",
              transform: (data) => {
                const relationEntites = data.seeds
                  .find(
                    (seed) =>
                      seed.name === "file" &&
                      seed.type === "model" &&
                      seed.module === "file-storage",
                  )
                  ?.seeds?.filter(
                    (seed) =>
                      seed.dump.id === data.entity.dump.fileStorageModuleFileId,
                  );

                return relationEntites?.[0].new.id;
              },
            },
          ],
        },
      },
    });
  }
}
