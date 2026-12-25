import { defineTool } from "../../../registrations";
import { ContentModelGetByIdInputSchema } from "../../../../lib/content-management/schemas";
import { getContentModelRecordById } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";

export const modelRecordGetTool = defineTool(
  "model-record-get",
  {
    title: "Get SinglePageStartup model record",
    description:
      "Get one model record by id. Set deleted to only for deleted records.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: ContentModelGetByIdInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const record = await getContentModelRecordById(args, { authHeaders });

      return okResponse("model-record-get", record);
    }),
);
