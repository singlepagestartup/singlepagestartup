import { defineTool } from "../../../registrations";
import { ContentModelSelectorSchema } from "../../../../lib/content-management/schemas";
import { describeContentModel } from "../../../../lib/content-management/operations";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";

export const modelSchemaTool = defineTool(
  "model-schema",
  {
    title: "Describe SinglePageStartup model schema",
    description:
      "Return fields, required fields, localized fields, variants, examples, and supported operations for one model.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: ContentModelSelectorSchema.shape,
  },
  (args) =>
    withContentErrorResponse(async () => {
      const schema = await describeContentModel(args);

      return okResponse("model-schema", schema);
    }),
);
