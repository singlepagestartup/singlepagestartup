import { defineTool } from "../../../registrations";
import { ContentModelCreateInputSchema } from "../../../../lib/content-management/schemas";
import { createContentModelRecord } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";
import { MUTATION_SAFETY_DESCRIPTION } from "../../../../lib/guidance";

export const modelRecordCreateTool = defineTool(
  "model-record-create",
  {
    title: "Create SinglePageStartup model record",
    description: `Create one model record. dryRun defaults to true; set dryRun to false to write. Uses direct model CRUD Permissions. For personal publications use sdk-call with rbac.subject.createArticle.${MUTATION_SAFETY_DESCRIPTION}`,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: true,
    },
    inputSchema: ContentModelCreateInputSchema.shape,
  },
  (args, extra) =>
    withContentErrorResponse(async () => {
      const authHeaders = getMcpAuthHeaders(extra);

      const record = await createContentModelRecord(args, {
        authHeaders,
      });

      return okResponse("model-record-create", record);
    }),
);
