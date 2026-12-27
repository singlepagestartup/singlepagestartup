import { defineTool } from "../../../registrations";
import { ContentRelationFindInputSchema } from "../../../../lib/content-management/schemas";
import { findContentRelationRecords } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";

export const relationRecordFindTool = defineTool(
  "relation-record-find",
  {
    title: "Find SinglePageStartup relation records",
    description:
      "Find records for one relation with filters, order, limit, and offset. Set deleted to only for deleted records.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: ContentRelationFindInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const records = await findContentRelationRecords(args, { authHeaders });

      return okResponse("relation-record-find", records);
    }),
);
