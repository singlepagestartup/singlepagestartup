import type { IContentRelation } from "@sps/shared-backend-api";
import { api } from "@sps/website-builder/relations/widgets-to-buttons-arrays/sdk/server";

const buttonsArray = {
  parent: "website-builder/models/widget",
  parentKey: "widgetId",
  childKey: "buttonsArrayId",
  source: "website-builder/models/buttons-array",
};

export const content = {
  api,
  variants: {
    default: buttonsArray,
    additional: buttonsArray,
    extra: buttonsArray,
  },
} satisfies IContentRelation;
