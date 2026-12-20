import { defineResource, defineTool } from "../../../registrations";
import { describeContentEntities } from "../../../../lib/content-management/operations";
import {
  okEnvelope,
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";

export const moduleListResource = defineResource(
  "module-list",
  "singlepagestartup://modules",
  {
    title: "SinglePageStartup modules",
    description:
      "Discover modules with nested model and relation summaries for compact MCP tools.",
  },
  async (uri) => {
    return {
      contents: [
        {
          uri: uri.href,
          text: JSON.stringify(
            okEnvelope("module-list", describeContentEntities()),
            null,
            2,
          ),
        },
      ],
    };
  },
);

export const moduleListTool = defineTool(
  "module-list",
  {
    title: "List SinglePageStartup modules",
    description:
      "After reading project-guide, list modules with nested models and relations available through compact SinglePageStartup MCP tools.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: {},
  },
  () =>
    withContentErrorResponse(() =>
      okResponse("module-list", describeContentEntities()),
    ),
);
