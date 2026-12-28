import type { Context } from "hono";
import { crmWorkspaceInputs } from "@sps/rbac/models/subject/sdk/model";
import type { Service } from "../../../../service/singlepage/crm/workspace";
import { workspaceActor, readWorkspaceInput, workspaceError } from "./input";
export class Handler {
  constructor(protected readonly service: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const actorId = workspaceActor(c);
      const input = await readWorkspaceInput(
        c,
        crmWorkspaceInputs.setEmployeeWorkWallet,
      );
      const data = await this.service.setEmployeeWorkWallet(actorId, input);
      return c.json({ data });
    } catch (error) {
      workspaceError(error);
    }
  }
}
