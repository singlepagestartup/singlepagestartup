import { getHttpErrorType } from "@sps/backend-utils";
import { Service as ProfileSources } from "../../../../../../../../../../../../service/singlepage/social-module/profile/knowledge/sources";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../../../../../../../../../../service";

export class Handler {
  service: Service;
  knowledgeService: ProfileSources;

  constructor(service: Service) {
    this.service = service;
    this.knowledgeService = new ProfileSources(service);
  }

  async execute(c: Context, next: any): Promise<Response> {
    try {
      const knowledgeModuleSourceId = c.req.param("knowledgeModuleSourceId");

      if (!knowledgeModuleSourceId) {
        throw new Error(
          "Validation error. No knowledgeModuleSourceId provided",
        );
      }

      const knowledge = await this.knowledgeService.knowledgeFor(
        c.get("storeEmployeeTrainingScope"),
      );
      const index = await knowledge.reindexSource(knowledgeModuleSourceId);

      return c.json({ data: index });
    } catch (error: unknown) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
