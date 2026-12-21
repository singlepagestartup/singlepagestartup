import { defineTool } from "../../../registrations";
import { ContentRelationSelectorSchema } from "../../../../lib/content-management/schemas";
import { describeContentRelation } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";

export const relationSchemaTool = defineTool(
  "relation-schema",
  {
    title: "Describe SinglePageStartup relation schema",
    description:
      "Return fields, relation fields, variants, examples, and supported operations for one relation.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: ContentRelationSelectorSchema.shape,
  },
  (args) =>
    withContentErrorResponse(async () => {
      const schema = await describeContentRelation(args);

      return okResponse("relation-schema", schema);
    }),
);
