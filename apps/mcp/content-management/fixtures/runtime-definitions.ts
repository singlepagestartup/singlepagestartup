import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import { defineTool } from "../registrations";
import type { IMcpStartup } from "../types";
import { counter, echo } from "./definitions";
import { projectGuideTool } from "../singlepage/guidance/project-guide";
import { getMcpAuthHeaders } from "../../lib/auth";
import { okResponse } from "../../lib/content-management/response";

const currentSubject = defineTool(
  "fixture-current-subject",
  { description: "Read the signed-in Subject", inputSchema: {} },
  async (_args, extra) => {
    const subject = await rbacModuleSubjectApi.authenticationMe({
      options: {
        headers: {
          ...getMcpAuthHeaders(extra),
          "X-MCP-Fixture-Read": "current-subject",
        },
      },
    });
    return okResponse("current-subject", {
      id: subject?.id,
      authenticated: subject?.authenticated,
    });
  },
);

export const runtimeStartup = {
  instructions: ["Startup runtime fixture instructions"],
  add: [echo, counter, currentSubject],
  override: [
    defineTool(
      projectGuideTool.name,
      {
        ...projectGuideTool.config,
        description: "Startup fixture project guide",
      },
      projectGuideTool.handler,
    ),
  ],
} satisfies IMcpStartup;
