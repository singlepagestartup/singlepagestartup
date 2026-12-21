import { Configuration as ParentConfiguration } from "@sps/shared-backend-api";
import {
  Table,
  storedInsertSchema,
  selectSchema,
  dataDirectory,
} from "@sps/rbac/relations/subjects-to-billing-module-transactions/backend/repository/database";
import { injectable } from "inversify";

@injectable()
export class Configuration extends ParentConfiguration {
  constructor() {
    super({
      repository: {
        type: "database",
        Table: Table,
        insertSchema: storedInsertSchema,
        selectSchema,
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
          name: "subjects-to-billing-module-transactions",
          type: "relation",
        },
      },
    });
  }
}
