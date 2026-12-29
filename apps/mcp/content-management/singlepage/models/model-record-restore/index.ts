import { defineTool } from "../../../registrations";
import { ContentModelRestoreInputSchema } from "../../../../lib/content-management/schemas";
import { restoreContentRecord } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";
import { RESTORE_SAFETY_DESCRIPTION } from "../../../../lib/guidance";

export const modelRecordRestoreTool = defineTool(
  "model-record-restore",
  {
    title: "Restore a deleted model record",
    description: `Restore a deleted model record using its exact deletedAt timestamp.${RESTORE_SAFETY_DESCRIPTION}`,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: true,
    },
    inputSchema: ContentModelRestoreInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const result = await restoreContentRecord(args, {
        authHeaders,
      });

      return okResponse("model-record-restore", result);
    }),
);
