import { defineTool } from "../../../registrations";
import { ContentModelDeleteApplyInputSchema } from "../../../../lib/content-management/schemas";
import { applyDeleteContentModelRecord } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";
import { DELETE_SAFETY_DESCRIPTION } from "../../../../lib/guidance";

export const modelRecordDeleteApplyTool = defineTool(
  "model-record-delete-apply",
  {
    title: "Apply SinglePageStartup model delete",
    description: `Mark a model record as deleted only after model-record-delete-preview returned a matching confirmation token.${DELETE_SAFETY_DESCRIPTION}`,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: true,
    },
    inputSchema: ContentModelDeleteApplyInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const deletion = await applyDeleteContentModelRecord(args, {
        authHeaders,
      });

      return okResponse("model-record-delete-apply", deletion);
    }),
);
