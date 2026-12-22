import { CRUDService } from "@sps/shared-backend-api";
import {
  decisionInputUpdateSchema,
  isTerminalExecution,
  type IModel,
} from "@sps/rbac/models/execution/sdk/model";
import { z } from "zod";
import type { Service } from "..";

/** The execution's stored records can be corrected after the workflow finishes. */
export class Records extends CRUDService<IModel> {
  constructor(private readonly execution: Service) {
    super(execution.repository);
  }

  override find(props?: Parameters<Service["find"]>[0]) {
    return this.execution.find(props);
  }

  override count(props?: Parameters<Service["count"]>[0]) {
    return this.execution.count(props);
  }

  override findById(props: { id: string }) {
    return this.execution.findById(props);
  }

  override create(props: Parameters<Service["create"]>[0]) {
    return this.execution.create(props);
  }

  override findOrCreate(props: Parameters<Service["findOrCreate"]>[0]) {
    return this.execution.findOrCreate(props);
  }

  private async assertTerminalExecution(id: string) {
    const record = await this.execution.repository.lockById(id);
    if (!record) {
      throw new Error("Not found. Execution");
    }
    if (!isTerminalExecution(record)) {
      throw new Error("Conflict error. The execution is still in progress");
    }
  }

  override async update({ id, data }: { id: string; data: Partial<IModel> }) {
    if (!z.uuid().safeParse(id).success) {
      throw new Error("Unprocessable Entity error. Invalid execution ID");
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("Unprocessable Entity error. Invalid execution update");
    }
    return this.execution.repository.atomic(id, async () => {
      await this.assertTerminalExecution(id);
      if (
        data.state !== undefined &&
        !isTerminalExecution({ state: data.state })
      ) {
        throw new Error(
          "Conflict error. A finished execution cannot return to an active state",
        );
      }
      if (Object.hasOwn(data, "decisionInput")) {
        const parsed = decisionInputUpdateSchema.safeParse({
          decisionInput: data.decisionInput,
        });
        if (!parsed.success) {
          throw new Error("Unprocessable Entity error. Invalid decision input");
        }
      }
      return this.execution.update({ id, data });
    });
  }

  override async delete({ id }: { id: string }) {
    if (!z.uuid().safeParse(id).success) {
      throw new Error("Unprocessable Entity error. Invalid execution ID");
    }
    return this.execution.repository.atomic(id, async () => {
      await this.assertTerminalExecution(id);
      const dependency = await this.execution.repository.deletionDependency(id);
      if (dependency) {
        throw new Error(
          `Conflict error. The execution is linked to ${dependency}`,
        );
      }
      return this.execution.delete({ id });
    });
  }
}
