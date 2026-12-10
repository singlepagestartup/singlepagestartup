import { Configuration as ParentConfiguration } from "@sps/shared-backend-api";
import {
  Table,
  insertSchema,
  outputSchema,
  dataDirectory,
} from "@sps/rbac/models/identity/backend/repository/database";
import { injectable } from "inversify";

@injectable()
export class Configuration extends ParentConfiguration {
  constructor() {
    super({
      repository: {
        type: "database",
        Table: Table,
        insertSchema,
        // Sensitive credentials may only be read by the dedicated server operations.
        selectSchema: outputSchema,
        outputSchema,
        sensitive: true,
        dump: {
          active: false,
          type: "json",
          directory: dataDirectory,
        },
        seed: {
          active: false,
          module: "rbac",
          name: "identity",
          type: "model",
        },
      },
    });
  }
}
