import type { Service as Subject } from "../../../../../../../index";
import type {
  IStoreCreateEmployeeThreadInput,
  IStoreCreateEmployeeThreadResult,
} from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    actorId: string,
    employee: IStoreCreateEmployeeThreadInput,
  ): Promise<IStoreCreateEmployeeThreadResult> {
    const data = await this.subject.storeEmployees.createThread(
      actorId,
      employee,
    );
    return { kind: "create-employee-thread", data };
  }
}
