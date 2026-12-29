import { defineTool } from "../../../registrations";
import { ContentModelDeletePreviewInputSchema } from "../../../../lib/content-management/schemas";
import { previewDeleteContentModelRecord } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";

export const modelRecordDeletePreviewTool = defineTool(
  "model-record-delete-preview",
  {
    title: "Preview SinglePageStartup model delete",
    description:
      "Read an active model record and return the confirmation token required by model-record-delete-apply.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: ContentModelDeletePreviewInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const preview = await previewDeleteContentModelRecord(args, {
        authHeaders,
      });

      return okResponse("model-record-delete-preview", preview);
    }),
);
