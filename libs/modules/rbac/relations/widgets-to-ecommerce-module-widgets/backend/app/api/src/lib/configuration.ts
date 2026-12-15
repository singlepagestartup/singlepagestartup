import { route as recordRoute } from "@sps/rbac/relations/widgets-to-ecommerce-module-widgets/sdk/model";
import {
  IConfiguration,
  Configuration as ParentConfiguration,
} from "@sps/shared-backend-api";
import {
  Table,
  insertSchema,
  selectSchema,
  dataDirectory,
} from "@sps/rbac/relations/widgets-to-ecommerce-module-widgets/backend/repository/database";
import { injectable } from "inversify";

@injectable()
export class Configuration
  extends ParentConfiguration
  implements IConfiguration
{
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
          module: "rbac",
          name: "widgets-to-ecommerce-module-widgets",
          type: "relation",
          filters: [
            {
              column: "widgetId",
              method: "eq",
              value: ({ seeds, entity }) =>
                seeds
                  .find(
                    (seed) =>
                      seed.module === "rbac" &&
                      seed.type === "model" &&
                      seed.name === "widget",
                  )
                  ?.seeds.find((seed) => seed.dump.id === entity.dump.widgetId)
                  ?.new?.id ?? entity.dump.widgetId,
            },
            {
              column: "ecommerceModuleWidgetId",
              method: "eq",
              value: ({ seeds, entity }) =>
                seeds
                  .find(
                    (seed) =>
                      seed.module === "ecommerce" &&
                      seed.type === "model" &&
                      seed.name === "widget",
                  )
                  ?.seeds.find(
                    (seed) =>
                      seed.dump.id === entity.dump.ecommerceModuleWidgetId,
                  )?.new?.id ?? entity.dump.ecommerceModuleWidgetId,
            },
          ],
          transformers: [
            {
              field: "widgetId",
              transform: (data) => {
                const relationEntites = data.seeds
                  .find(
                    (seed) =>
                      seed.name === "widget" &&
                      seed.type === "model" &&
                      seed.module === "rbac",
                  )
                  ?.seeds?.filter(
                    (seed) => seed.dump.id === data.entity.dump.widgetId,
                  );

                return relationEntites?.[0].new.id;
              },
            },
            {
              field: "ecommerceModuleWidgetId",
              transform: (data) => {
                const relationEntites = data.seeds
                  .find(
                    (seed) =>
                      seed.name === "widget" &&
                      seed.type === "model" &&
                      seed.module === "ecommerce",
                  )
                  ?.seeds?.filter(
                    (seed) =>
                      seed.dump.id === data.entity.dump.ecommerceModuleWidgetId,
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
