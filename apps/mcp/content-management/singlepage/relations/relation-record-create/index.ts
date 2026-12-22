import { defineTool } from "../../../registrations";
import { ContentRelationCreateInputSchema } from "../../../../lib/content-management/schemas";
import { createContentRelationRecord } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";
import { MUTATION_SAFETY_DESCRIPTION } from "../../../../lib/guidance";

export const relationRecordCreateTool = defineTool(
  "relation-record-create",
  {
    title: "Create SinglePageStartup relation record",
    description: `Create one relation record. dryRun defaults to true; set dryRun to false to write.${MUTATION_SAFETY_DESCRIPTION}`,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: true,
    },
    inputSchema: ContentRelationCreateInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const record = await createContentRelationRecord(args, { authHeaders });

      return okResponse("relation-record-create", record);
    }),
);
