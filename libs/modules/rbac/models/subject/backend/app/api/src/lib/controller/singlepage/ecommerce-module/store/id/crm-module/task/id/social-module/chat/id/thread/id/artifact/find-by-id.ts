import type { Context } from "hono";
import type { Service } from "../../../../../../../../../../../../../../service/singlepage/ecommerce-module/store/id/crm-module/task/id/social-module/chat/id/thread/id/artifact/find-by-id";
import {
  storeActor,
  storeRequestError,
  storePath,
} from "../../../../../../../../../../input";
import { crmWorkspaceThreadSchema } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-workspace";
import { z } from "zod";
import { messageAttachmentResponse } from "../../../../../../../../../../../customer-work";

export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = storeActor(c);
      const scope = crmWorkspaceThreadSchema.parse(storePath(c));
      const artifactId = z.uuid().parse(c.req.param("artifactId"));
      const data = await this.operation.execute(actorId, scope, artifactId);
      const contentType = [
        "image/png",
        "image/jpeg",
        "image/webp",
        "application/pdf",
      ].find((mime) => mime === data.mimeType);
      return messageAttachmentResponse(data, c.req.method, contentType);
    } catch (error) {
      storeRequestError(error);
    }
  }
}
