import { Configuration as ParentConfiguration } from "@sps/shared-backend-api";
import {
  Table,
  insertSchema,
  selectSchema,
  dataDirectory,
} from "@sps/social/relations/actions-to-crm-module-tasks-to-stages/backend/repository/database";
import { injectable } from "inversify";

@injectable()
export class Configuration extends ParentConfiguration {
  constructor() {
    super({
      repository: {
        type: "database",
        cascade: {
          owner: "actionId",
          child: "crmModuleTaskStageId",
          mode: "link",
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
          module: "social",
          name: "actions-to-crm-module-tasks-to-stages",
          type: "relation",
        },
      },
    });
  }
}
