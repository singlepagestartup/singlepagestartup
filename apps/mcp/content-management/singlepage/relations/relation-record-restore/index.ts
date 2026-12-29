import { defineTool } from "../../../registrations";
import { ContentRelationRestoreInputSchema } from "../../../../lib/content-management/schemas";
import { restoreContentRecord } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";
import { RESTORE_SAFETY_DESCRIPTION } from "../../../../lib/guidance";

export const relationRecordRestoreTool = defineTool(
  "relation-record-restore",
  {
    title: "Restore a deleted relation record",
    description: `Restore a deleted relation record using its exact deletedAt timestamp.${RESTORE_SAFETY_DESCRIPTION}`,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: true,
    },
    inputSchema: ContentRelationRestoreInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const result = await restoreContentRecord(args, {
        authHeaders,
      });

      return okResponse("relation-record-restore", result);
    }),
);
