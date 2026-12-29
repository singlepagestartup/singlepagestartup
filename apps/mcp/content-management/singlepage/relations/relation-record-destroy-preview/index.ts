import { defineTool } from "../../../registrations";
import { ContentRelationDestroyPreviewInputSchema } from "../../../../lib/content-management/schemas";
import { previewDestroyContentRecord } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";

export const relationRecordDestroyPreviewTool = defineTool(
  "relation-record-destroy-preview",
  {
    title: "Preview permanent removal of a relation record",
    description:
      "Read the deleted relation record and get deletedAt and a confirmationToken for relation-record-destroy-apply.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: ContentRelationDestroyPreviewInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const result = await previewDestroyContentRecord(args, {
        authHeaders,
      });

      return okResponse("relation-record-destroy-preview", result);
    }),
);
