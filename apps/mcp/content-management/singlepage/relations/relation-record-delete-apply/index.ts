import { defineTool } from "../../../registrations";
import { ContentRelationDeleteApplyInputSchema } from "../../../../lib/content-management/schemas";
import { applyDeleteContentRelationRecord } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";
import { DELETE_SAFETY_DESCRIPTION } from "../../../../lib/guidance";

export const relationRecordDeleteApplyTool = defineTool(
  "relation-record-delete-apply",
  {
    title: "Apply SinglePageStartup relation delete",
    description: `Mark a relation record as deleted only after relation-record-delete-preview returned a matching confirmation token.${DELETE_SAFETY_DESCRIPTION}`,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: true,
    },
    inputSchema: ContentRelationDeleteApplyInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const deletion = await applyDeleteContentRelationRecord(args, {
        authHeaders,
      });

      return okResponse("relation-record-delete-apply", deletion);
    }),
);
