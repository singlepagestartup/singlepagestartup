import { defineResource, defineTool } from "../../../registrations";
import {
  okEnvelope,
  okResponse,
} from "../../../../lib/content-management/response";
import {
  CONTENT_OPERATIONS_GUIDE_RESOURCE_URI,
  CONTENT_OPERATIONS_GUIDE,
} from "../../../../lib/guidance";

export const contentOperationsGuideResource = defineResource(
  "content-operations-guide",
  CONTENT_OPERATIONS_GUIDE_RESOURCE_URI,
  {
    title: "SinglePageStartup content operations guide",
    description:
      "Required read, impact-check, dry-run, commit, read-back, compare, ambiguity, and reporting protocol for SinglePageStartup mutations.",
    mimeType: "application/json",
  },
  async (uri) => {
    return {
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(
            okEnvelope("content-operations-guide", CONTENT_OPERATIONS_GUIDE),
            null,
            2,
          ),
        },
      ],
    };
  },
);

export const contentOperationsGuideTool = defineTool(
  "content-operations-guide",
  {
    title: "Read SinglePageStartup content operations guide",
    description:
      "Read this before every SinglePageStartup create, update, delete, restore or destroy operation. Returns the required same-connector mutation protocol, ambiguity handling, verification statuses, operation flows, and anti-patterns.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: {},
  },
  async () => okResponse("content-operations-guide", CONTENT_OPERATIONS_GUIDE),
);
