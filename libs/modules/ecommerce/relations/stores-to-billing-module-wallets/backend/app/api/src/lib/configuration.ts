import { route } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/sdk/model";
import { Configuration as ParentConfiguration } from "@sps/shared-backend-api";
import {
  Table,
  insertSchema,
  selectSchema,
  dataDirectory,
} from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database";
import { injectable } from "inversify";

@injectable()
export class Configuration extends ParentConfiguration {
  constructor() {
    super({
      repository: {
        recordRoute: route,
        type: "database",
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
          module: "ecommerce",
          name: "stores-to-billing-module-wallets",
          type: "relation",
          filters: [],
          transformers: [],
        },
      },
    });
  }
}
