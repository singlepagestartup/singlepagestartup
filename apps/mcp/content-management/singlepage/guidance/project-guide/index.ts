import { defineResource, defineTool } from "../../../registrations";
import {
  okEnvelope,
  okResponse,
} from "../../../../lib/content-management/response";
import {
  PROJECT_GUIDE_RESOURCE_URI,
  PROJECT_GUIDE,
} from "../../../../lib/guidance";

export const projectGuideResource = defineResource(
  "project-guide",
  PROJECT_GUIDE_RESOURCE_URI,
  {
    title: "SinglePageStartup project guide",
    description:
      "Project architecture, MCP boundaries, content composition, task routing, documentation order, and non-negotiable SinglePageStartup rules. Read this before the first SinglePageStartup operation in a task.",
    mimeType: "application/json",
  },
  async (uri) => {
    return {
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(
            okEnvelope("project-guide", PROJECT_GUIDE),
            null,
            2,
          ),
        },
      ],
    };
  },
);

export const projectGuideTool = defineTool(
  "project-guide",
  {
    title: "Read SinglePageStartup project guide",
    description:
      "Read this first for every SinglePageStartup task. Returns project architecture, MCP boundaries, content composition, task routing, documentation order, and non-negotiable rules.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: {},
  },
  async () => okResponse("project-guide", PROJECT_GUIDE),
);
