import type { Context } from "hono";
import type { Service } from "../../../../../../../../../../../../../../../../service/singlepage/ecommerce-module/store/id/crm-module/task/id/social-module/chat/id/thread/id/message/id/attachment/find-by-id";
import {
  storeActor,
  storeRequestError,
  storePath,
} from "../../../../../../../../../../../../input";
import { crmWorkspaceThreadSchema } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-workspace";
import { z } from "zod";

export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = storeActor(c);
      const scope = crmWorkspaceThreadSchema.parse(storePath(c));
      const file = z
        .object({ messageId: z.uuid(), attachmentId: z.uuid() })
        .parse(storePath(c));
      return await this.operation.execute(actorId, scope, file, c.req.raw);
    } catch (error) {
      storeRequestError(error);
    }
  }
}
