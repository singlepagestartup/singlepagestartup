import type { IStoreEmployeePage } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async execute(
    actorId: string,
    input: { storeId: string; offset: number; limit: number; search?: string },
  ): Promise<IStoreEmployeePage> {
    await this.subject.storeAccess.access(actorId, input.storeId);
    return this.subject.catalogRead.storeEmployees({
      ...input,
      employeeVariants: this.subject.storeAccess.employeeVariants,
    });
  }
}
