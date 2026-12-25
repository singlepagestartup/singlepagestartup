import { defineTool } from "../../../registrations";
import { ContentRelationDestroyApplyInputSchema } from "../../../../lib/content-management/schemas";
import { applyDestroyContentRecord } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";
import { DESTROY_SAFETY_DESCRIPTION } from "../../../../lib/guidance";

export const relationRecordDestroyApplyTool = defineTool(
  "relation-record-destroy-apply",
  {
    title: "Permanently remove a relation record",
    description: `Permanently remove the deleted relation record on this installation using relation-record-destroy-preview.${DESTROY_SAFETY_DESCRIPTION}`,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: true,
    },
    inputSchema: ContentRelationDestroyApplyInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const result = await applyDestroyContentRecord(args, {
        authHeaders,
      });

      return okResponse("relation-record-destroy-apply", result);
    }),
);
