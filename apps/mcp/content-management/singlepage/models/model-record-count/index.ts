import { defineTool } from "../../../registrations";
import { ContentModelCountInputSchema } from "../../../../lib/content-management/schemas";
import { countContentModelRecords } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";

export const modelRecordCountTool = defineTool(
  "model-record-count",
  {
    title: "Count SinglePageStartup model records",
    description:
      "Count records for one model with optional filters. Set deleted to only for deleted records.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: ContentModelCountInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const count = await countContentModelRecords(args, { authHeaders });

      return okResponse("model-record-count", count);
    }),
);
