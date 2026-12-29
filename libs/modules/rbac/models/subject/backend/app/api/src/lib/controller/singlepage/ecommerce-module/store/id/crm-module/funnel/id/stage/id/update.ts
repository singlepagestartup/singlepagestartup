import type { Context } from "hono";
import type { Service } from "../../../../../../../../../../service/singlepage/ecommerce-module/store/id/crm-module/funnel/id/stage/id/update";
import {
  storeActor,
  readStoreInput,
  storeRequestError,
} from "../../../../../../input";
import {
  storeUpdateFunnelStageSchema,
  storeMoveFunnelStageSchema,
} from "@sps/rbac/models/subject/sdk/model";

export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = storeActor(c);
      const { stageId, ...input } = await readStoreInput(
        c,
        storeUpdateFunnelStageSchema.extend({
          stageId: storeMoveFunnelStageSchema.shape.stageId,
        }),
      );
      if (input.stage.id !== stageId)
        throw new Error("Validation error. The stage must match the path");
      const data = await this.operation.execute(actorId, input);
      return c.json({ data });
    } catch (error) {
      storeRequestError(error);
    }
  }
}
