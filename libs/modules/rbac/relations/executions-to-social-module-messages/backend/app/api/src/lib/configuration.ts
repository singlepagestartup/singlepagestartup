import { Configuration as ParentConfiguration } from "@sps/shared-backend-api";
import {
  Table,
  insertSchema,
  selectSchema,
  dataDirectory,
} from "@sps/rbac/relations/executions-to-social-module-messages/backend/repository/database";
import { injectable } from "inversify";

@injectable()
export class Configuration extends ParentConfiguration {
  constructor() {
    super({
      repository: {
        type: "database",
        // An execution records a message's provenance. It does not own the text.
        cascade: {
          owner: "executionId",
          child: "socialModuleMessageId",
          mode: "reference",
        },
        Table: Table,
        insertSchema,
        selectSchema,
        dump: {
          active: false,
          type: "json",
          directory: dataDirectory,
        },
        seed: {
          active: false,
          module: "rbac",
          name: "executions-to-social-module-messages",
          type: "relation",
        },
      },
    });
  }
}
