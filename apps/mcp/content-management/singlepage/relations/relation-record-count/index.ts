import { defineTool } from "../../../registrations";
import { ContentRelationCountInputSchema } from "../../../../lib/content-management/schemas";
import { countContentRelationRecords } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";

export const relationRecordCountTool = defineTool(
  "relation-record-count",
  {
    title: "Count SinglePageStartup relation records",
    description:
      "Count records for one relation with optional filters. Set deleted to only for deleted records.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: ContentRelationCountInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const count = await countContentRelationRecords(args, { authHeaders });

      return okResponse("relation-record-count", count);
    }),
);
