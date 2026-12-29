import { defineTool } from "../../../registrations";
import { ContentModelDestroyPreviewInputSchema } from "../../../../lib/content-management/schemas";
import { previewDestroyContentRecord } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";

export const modelRecordDestroyPreviewTool = defineTool(
  "model-record-destroy-preview",
  {
    title: "Preview permanent removal of a model record",
    description:
      "Read the deleted model record and get deletedAt and a confirmationToken for model-record-destroy-apply.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: ContentModelDestroyPreviewInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const result = await previewDestroyContentRecord(args, {
        authHeaders,
      });

      return okResponse("model-record-destroy-preview", result);
    }),
);
