import "reflect-metadata";
import { inject, injectable } from "inversify";
import { CRUDService, DI } from "@sps/shared-backend-api";
import type { IModel } from "@sps/rbac/relations/executions-to-social-module-messages/sdk/model";
import type { Repository } from "../../repository";

interface ILinkMessage {
  executionId: string;
  socialModuleMessageId: string;
  variant: "input" | "origin-input" | "output";
}

@injectable()
export class Service extends CRUDService<IModel> {
  hasPublishedOutput(...args: Parameters<Repository["hasPublishedOutput"]>) {
    return this.repository.hasPublishedOutput(...args);
  }

  declare repository: Repository;

  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }

  link(data: ILinkMessage): Promise<IModel> {
    return this.repository.withExecutionLock(data.executionId, async () => {
      const [existing] = await this.find({
        params: {
          filters: {
            and: [
              { column: "executionId", method: "eq", value: data.executionId },
              {
                column: "socialModuleMessageId",
                method: "eq",
                value: data.socialModuleMessageId,
              },
              { column: "variant", method: "eq", value: data.variant },
            ],
          },
          limit: 1,
        },
      });
      if (existing) {
        return existing;
      }
      return this.create({ data });
    });
  }
}
