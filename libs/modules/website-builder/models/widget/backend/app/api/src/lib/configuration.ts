import { publicationPrivateMaterialVariant } from "@sps/shared-utils";
import {
  IConfiguration,
  Configuration as ParentConfiguration,
} from "@sps/shared-backend-api";
import {
  Table,
  insertSchema,
  selectSchema,
  dataDirectory,
} from "@sps/website-builder/models/widget/backend/repository/database";
import { protectedTextWidgetVariant } from "@sps/website-builder/models/widget/sdk/model";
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
        excludedVariant: publicationPrivateMaterialVariant,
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
          name: "widget",
          type: "model",
          include: (widget) => widget.variant !== protectedTextWidgetVariant,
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
