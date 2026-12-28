import type { Service as Workspace } from "./index";
import type { ICrmWorkspaceInputs } from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly workspace: Workspace) {}
  async execute(actorId: string, funnel: ICrmWorkspaceInputs["createFunnel"]) {
    if ("funnelId" in funnel)
      throw new Error(
        "Validation error. Omit the funnel identifier when creating a funnel",
      );
    const options = await this.workspace.options(
      actorId,
      funnel.storeId,
      false,
    );

    const saved =
      await this.workspace.subject.modules.ecommerce.storesToCrmModuleFunnels.save(
        funnel,
        async (definition) => {
          await this.workspace.lockFunnelAccess(actorId, funnel.storeId);
          this.workspace.validateFunnelStages(
            definition,
            undefined,
            options,
            funnel.kind,
          );
        },
      );
    return { kind: "save" as const, data: saved };
  }
}
