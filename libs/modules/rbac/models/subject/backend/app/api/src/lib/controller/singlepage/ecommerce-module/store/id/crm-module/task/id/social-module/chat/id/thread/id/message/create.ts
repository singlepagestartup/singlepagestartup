import type { Context } from "hono";
import type { Service } from "../../../../../../../../../../../../../../service/singlepage/ecommerce-module/store/id/crm-module/task/id/social-module/chat/id/thread/id/message/create";
import {
  storeActor,
  storeRequestError,
  storePath,
} from "../../../../../../../../../../input";
import {
  crmWorkspaceThreadMessageSchema,
  crmWorkspaceThreadSchema,
} from "@sps/rbac/models/subject/sdk/model/src/lib/crm-workspace";
import { z } from "zod";

export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = storeActor(c);
      const scope = crmWorkspaceThreadSchema.parse(storePath(c));
      const form = await c.req.formData();
      const message = crmWorkspaceThreadMessageSchema.parse({
        text: form.get("text"),
        operationKey: form.get("operationKey"),
      });
      const files = z.array(z.instanceof(File)).parse(form.getAll("files"));
      const data = await this.operation.execute(actorId, scope, {
        ...message,
        files,
      });
      c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
      return c.json({ data });
    } catch (error) {
      storeRequestError(error);
    }
  }
}
