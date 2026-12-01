import { Configuration as ParentConfiguration } from "@sps/shared-backend-api";
import {
  Observation,
  insertSchema,
  selectSchema,
  dataDirectory,
} from "@sps/billing/relations/currencies-to-currencies/backend/repository/database";
import { injectable } from "inversify";

@injectable()
export class Configuration extends ParentConfiguration {
  constructor() {
    super({
      repository: {
        type: "database",
        Table: Observation,
        insertSchema,
        selectSchema,
        dump: {
          active: false,
          type: "json",
          directory: dataDirectory,
        },
        seed: {
          active: false,
          module: "billing",
          name: "currencies-to-currencies",
          type: "relation",
        },
      },
    });
  }
}
