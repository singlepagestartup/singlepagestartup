import { defineTool } from "../../../registrations";
import { ContentRelationDeletePreviewInputSchema } from "../../../../lib/content-management/schemas";
import { previewDeleteContentRelationRecord } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";

export const relationRecordDeletePreviewTool = defineTool(
  "relation-record-delete-preview",
  {
    title: "Preview SinglePageStartup relation delete",
    description:
      "Read an active relation record and return the confirmation token required by relation-record-delete-apply.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: ContentRelationDeletePreviewInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const preview = await previewDeleteContentRelationRecord(args, {
        authHeaders,
      });

      return okResponse("relation-record-delete-preview", preview);
    }),
);
