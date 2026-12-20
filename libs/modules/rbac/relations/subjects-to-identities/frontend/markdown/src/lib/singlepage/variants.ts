import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderProviderConnection } from "./provider-connection";
import { render as renderProviderConnectionHistory } from "./provider-connection-history";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "provider-connection": renderProviderConnection,
    "provider-connection-history": renderProviderConnectionHistory,
  },
};
