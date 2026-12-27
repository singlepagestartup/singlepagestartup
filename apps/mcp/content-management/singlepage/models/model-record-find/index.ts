import { defineTool } from "../../../registrations";
import { ContentModelFindInputSchema } from "../../../../lib/content-management/schemas";
import { findContentModelRecords } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";

export const modelRecordFindTool = defineTool(
  "model-record-find",
  {
    title: "Find SinglePageStartup model records",
    description:
      "Find records for one model with filters, order, limit, and offset. For a list of titles, request fields such as id, title, and slug. Omit fields for full content. Set deleted to only for deleted records.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: ContentModelFindInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const records = await findContentModelRecords(args, { authHeaders });

      return okResponse("model-record-find", records);
    }),
);
