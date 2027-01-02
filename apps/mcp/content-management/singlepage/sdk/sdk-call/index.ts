import { z } from "zod";
import { defineTool } from "../../../registrations";
import {
  callSdkMethod,
  sdkCallMetadata,
} from "../../../../lib/content-management/sdk-methods";
import { getMcpAuthHeaders } from "../../../../lib/content-management/auth";
import {
  okResponse,
  withContentErrorResponse,
} from "../../../../lib/content-management/response";
import { MUTATION_SAFETY_DESCRIPTION } from "../../../../lib/guidance";

export const sdkCallTool = defineTool(
  "sdk-call",
  {
    title: "Call a server SDK method as the signed-in user",
    description:
      "Use the exact method and props from sdk-methods. For author articles first read rbac.subject.articleWorkspace then create the teaser draft with rbac.subject.createArticle. Add each body block via rbac.subject.createArticleWidget, verify the blocks in articleWorkspace and call rbac.subject.updateArticle with status published only if asked. Subject.id and authorization come from the connection. Set dryRun false for reads and commits. The API checks Permissions and relationships." +
      MUTATION_SAFETY_DESCRIPTION,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      method: z.string().min(1).max(256),
      props: z.record(z.string(), z.unknown()).default({}),
      dryRun: z.boolean().default(true),
    },
  },
  (args, extra) => {
    const meta = sdkCallMetadata(args);
    return withContentErrorResponse(
      async () =>
        okResponse(
          "sdk-call",
          await callSdkMethod(
            args,
            getMcpAuthHeaders(extra),
            extra._meta?.["singlepagestartup.com/message"],
          ),
          meta,
        ),
      { type: "sdk-call", meta },
    );
  },
);
