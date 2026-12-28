import type { Service as Subject } from "../../../../index";
import type {
  IStoreCreateEmployeeInput,
  IStoreCreateEmployeeResult,
} from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    actorId: string,
    employee: IStoreCreateEmployeeInput,
  ): Promise<IStoreCreateEmployeeResult> {
    const data = await this.subject.storeEmployees.create(actorId, employee);
    return { kind: "create-employee", data };
  }
}
