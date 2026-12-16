import { isDeepStrictEqual } from "node:util";
import { route as recordRoute } from "@sps/host/models/metadata/sdk/model";
import { Configuration as ParentConfiguration } from "@sps/shared-backend-api";
import {
  Table,
  insertSchema,
  selectSchema,
  dataDirectory,
} from "@sps/host/models/metadata/backend/repository/database";
import { injectable } from "inversify";

@injectable()
export class Configuration extends ParentConfiguration {
  constructor() {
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
          name: "metadata",
          type: "model",
          filters: [
            {
              column: "id",
              method: "eq",
              value: ({ entity: { dump, db = [] } }) => {
                if (db.some((row) => row.id === dump.id)) {
                  return dump.id;
                }

                // Inserts remap IDs. A timestamp alone can also belong to a local record.
                const createdAt = new Date(dump.createdAt).getTime();
                const fields = Object.entries(dump).filter(
                  ([key]) => !["id", "createdAt", "updatedAt"].includes(key),
                );
                const copies = db
                  .filter(
                    (row) =>
                      new Date(row.createdAt).getTime() === createdAt &&
                      fields.every(([key, value]) =>
                        isDeepStrictEqual(row[key], value),
                      ),
                  )
                  .map((row) => row.id)
                  .sort();

                // Older seeds can have several equivalent graphs. Keep every other copy intact.
                return copies[0] ?? dump.id;
              },
            },
          ],
        },
      },
    });
  }
}
