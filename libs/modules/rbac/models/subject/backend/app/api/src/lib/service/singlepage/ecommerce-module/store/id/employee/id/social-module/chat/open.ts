import type { Service as Subject } from "../../../../../../../index";
import type {
  IStoreOpenEmployeeChatInput,
  IStoreOpenEmployeeChatResult,
} from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(
    actorId: string,
    employee: IStoreOpenEmployeeChatInput,
  ): Promise<IStoreOpenEmployeeChatResult> {
    const data = await this.subject.storeEmployees.open(actorId, employee);
    return { kind: "open-employee-chat", data };
  }
}
