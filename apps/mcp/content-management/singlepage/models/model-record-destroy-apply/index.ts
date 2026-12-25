import { defineTool } from "../../../registrations";
import { ContentModelDestroyApplyInputSchema } from "../../../../lib/content-management/schemas";
import { applyDestroyContentRecord } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";
import { DESTROY_SAFETY_DESCRIPTION } from "../../../../lib/guidance";

export const modelRecordDestroyApplyTool = defineTool(
  "model-record-destroy-apply",
  {
    title: "Permanently remove a model record",
    description: `Permanently remove the deleted model record on this installation using model-record-destroy-preview.${DESTROY_SAFETY_DESCRIPTION}`,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: true,
    },
    inputSchema: ContentModelDestroyApplyInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const result = await applyDestroyContentRecord(args, {
        authHeaders,
      });

      return okResponse("model-record-destroy-apply", result);
    }),
);
