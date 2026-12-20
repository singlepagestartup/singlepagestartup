import { defineTool } from "../../../registrations";
import { ContentRelationUpdateInputSchema } from "../../../../lib/content-management/schemas";
import { updateContentRelationRecord } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";
import { MUTATION_SAFETY_DESCRIPTION } from "../../../../lib/guidance";

export const relationRecordUpdateTool = defineTool(
  "relation-record-update",
  {
    title: "Update SinglePageStartup relation record",
    description: `Update one relation record. dryRun defaults to true; set dryRun to false to write.${MUTATION_SAFETY_DESCRIPTION}`,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: true,
    },
    inputSchema: ContentRelationUpdateInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const record = await updateContentRelationRecord(args, { authHeaders });

      return okResponse("relation-record-update", record);
    }),
);
