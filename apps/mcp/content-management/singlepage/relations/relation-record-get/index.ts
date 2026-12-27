import { defineTool } from "../../../registrations";
import { ContentRelationGetByIdInputSchema } from "../../../../lib/content-management/schemas";
import { getContentRelationRecordById } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";

export const relationRecordGetTool = defineTool(
  "relation-record-get",
  {
    title: "Get SinglePageStartup relation record",
    description:
      "Get one relation record by id. Set deleted to only for deleted records.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: ContentRelationGetByIdInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const record = await getContentRelationRecordById(args, { authHeaders });

      return okResponse("relation-record-get", record);
    }),
);
