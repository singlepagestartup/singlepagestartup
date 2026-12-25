import { publicationPrivateMaterialVariant } from "@sps/shared-utils";
import { route as recordRoute } from "@sps/website-builder/relations/widgets-to-buttons-arrays/sdk/model";
import { Configuration as ParentConfiguration } from "@sps/shared-backend-api";
import {
  Table,
  insertSchema,
  selectSchema,
  dataDirectory,
} from "@sps/website-builder/relations/widgets-to-buttons-arrays/backend/repository/database";
import { injectable } from "inversify";

@injectable()
export class Configuration extends ParentConfiguration {
  constructor() {
    super({
      repository: {
        type: "database",
        cascade: {
          owner: "widgetId",
          child: "buttonsArrayId",
          mode: "owned",
          variants: [publicationPrivateMaterialVariant],
          childVariants: [publicationPrivateMaterialVariant],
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
          name: "widgets-to-buttons-arrays",
          type: "relation",
          filters: [
            {
              column: "widgetId",
              method: "eq",
              value: (data) => {
                const widgetSeed = data.seeds.find(
                  (seed) =>
                    seed.name === "widget" &&
                    seed.type === "model" &&
                    seed.module === "website-builder",
                );

                const widgetEntity = widgetSeed?.seeds.find(
                  (seed) => seed.dump.id === data.entity.dump.widgetId,
                );

                return widgetEntity?.new?.id || data.entity.dump.widgetId;
              },
            },
            {
              column: "buttonsArrayId",
              method: "eq",
              value: (data) => {
                const buttonsArraySeed = data.seeds.find(
                  (seed) =>
                    seed.name === "buttons-array" &&
                    seed.type === "model" &&
                    seed.module === "website-builder",
                );

                const buttonsArrayEntity = buttonsArraySeed?.seeds.find(
                  (seed) => seed.dump.id === data.entity.dump.buttonsArrayId,
                );

                return (
                  buttonsArrayEntity?.new?.id || data.entity.dump.buttonsArrayId
                );
              },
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
                      seed.module === "website-builder",
                  )
                  ?.seeds?.filter(
                    (seed) => seed.dump.id === data.entity.dump.widgetId,
                  );

                return relationEntites?.[0].new.id;
              },
            },
            {
              field: "buttonsArrayId",
              transform: (data) => {
                const relationEntites = data.seeds
                  .find(
                    (seed) =>
                      seed.name === "buttons-array" &&
                      seed.type === "model" &&
                      seed.module === "website-builder",
                  )
                  ?.seeds?.filter(
                    (seed) => seed.dump.id === data.entity.dump.buttonsArrayId,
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
