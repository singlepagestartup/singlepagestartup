import { Configuration as ParentConfiguration } from "@sps/shared-backend-api";
import {
  Table,
  storedInsertSchema,
  storedSelectSchema,
  selectSchema,
  dataDirectory,
} from "@sps/rbac/models/subject/backend/repository/database";
import { injectable } from "inversify";

@injectable()
export class Configuration extends ParentConfiguration {
  constructor() {
    super({
      repository: {
        type: "database",
        Table: Table,
        insertSchema: storedInsertSchema,
        selectSchema: storedSelectSchema,
        outputSchema: selectSchema,
        sensitive: true,
        dump: {
          active: false,
          type: "json",
          directory: dataDirectory,
        },
        seed: {
          active: false,
          module: "rbac",
          name: "subject",
          type: "model",
          filters: [
            {
              column: "slug",
              method: "eq",
              value: (data) => {
                return data.entity.dump.slug;
              },
            },
          ],
        },
      },
    });
  }
}
