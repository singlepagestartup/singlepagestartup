import { getHttpErrorType } from "@sps/backend-utils";
import { Service as KnowledgeService } from "@sps/knowledge/backend/app/api/src/lib/service";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../../../../../../../../../../../service";

export class Handler {
  service: Service;
  knowledgeService: KnowledgeService;

  constructor(service: Service) {
    this.service = service;
    this.knowledgeService = new KnowledgeService();
  }

  async execute(c: Context, next: any): Promise<Response> {
    try {
      const knowledgeModuleSourceId = c.req.param("knowledgeModuleSourceId");

      if (!knowledgeModuleSourceId) {
        throw new Error(
          "Validation error. No knowledgeModuleSourceId provided",
        );
      }

      if (c.req.query("unlink") === "true") {
        throw new Error(
          "Validation error. Open the source and confirm deletion.",
        );
      }
      const source = await this.knowledgeService.deleteSource(
        knowledgeModuleSourceId,
      );

      return c.json({ data: source });
    } catch (error: unknown) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
