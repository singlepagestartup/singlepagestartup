import { z } from "zod";
import { defineTool } from "../../../registrations";
import { discoverSdkMethods } from "../../../../lib/content-management/sdk-methods";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";

export const sdkMethodsTool = defineTool(
  "sdk-methods",
  {
    title: "Find server SDK methods and inspect their arguments",
    description:
      "Search SDK names and English descriptions, e.g. author profiles or AttributeSet. Set includeDescriptions to see purposes on this page. Use an exact name like rbac.subject.createArticle for props and authorization. Discovery grants no access.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      query: z.string().trim().min(1).max(256),
      includeDescriptions: z.boolean().default(false),
      offset: z.number().int().nonnegative().default(0),
      limit: z.number().int().min(1).max(40).default(12),
    },
  },
  (args) =>
    withContentErrorResponse(() =>
      okResponse("sdk-methods", discoverSdkMethods(args)),
    ),
);
