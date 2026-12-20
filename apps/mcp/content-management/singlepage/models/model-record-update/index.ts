import { defineTool } from "../../../registrations";
import { ContentModelUpdateInputSchema } from "../../../../lib/content-management/schemas";
import { updateContentModelRecord } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";
import { MUTATION_SAFETY_DESCRIPTION } from "../../../../lib/guidance";

export const modelRecordUpdateTool = defineTool(
  "model-record-update",
  {
    title: "Update SinglePageStartup model record",
    description: `Update one model record. dryRun defaults to true; set dryRun to false to write.${MUTATION_SAFETY_DESCRIPTION}`,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: true,
    },
    inputSchema: ContentModelUpdateInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const record = await updateContentModelRecord(args, { authHeaders });

      return okResponse("model-record-update", record);
    }),
);
