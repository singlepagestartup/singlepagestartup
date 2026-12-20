import { defineTool } from "../../../registrations";
import { HostGraphPreviewInputSchema } from "../../../../lib/content-management/schemas";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { resolveHostGraph } from "../../../../lib/content-management/host-graph";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";

export const pagePreviewTool = defineTool(
  "page-preview",
  {
    title: "Preview SinglePageStartup page content graph",
    description:
      "Resolve a page URL through page widgets, host widgets and external widget relations. Include one level of widgets-to-website-builder-module-widgets content links when available. Read-only; other relations use relation-record tools.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: HostGraphPreviewInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const preview = await resolveHostGraph(args, { authHeaders });

      return okResponse("page-preview", preview);
    }),
);
