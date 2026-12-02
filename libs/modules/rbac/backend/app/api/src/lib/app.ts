import "reflect-metadata";
import {
  DI,
  ModuleApp,
  type IAppAssembly,
  type IExceptionFilter,
  type IModuleApp,
} from "@sps/shared-backend-api";
import { inject, injectable } from "inversify";
import { Apps } from "./apps";
import { createService as createWorkAttempt } from "@sps/rbac/models/work-attempt/backend/app/api/src/lib/bootstrap";
import { ProviderConnections } from "@sps/rbac/models/work-attempt/backend/app/api/src/lib/service/singlepage/provider-connections";

export interface IApp extends IModuleApp<Apps> {
  resolveSubjectId(token: string): Promise<string>;
}

@injectable()
export class App extends ModuleApp<Apps> implements IApp {
  constructor(
    @inject(DI.IExceptionFilter) exceptionFilter: IExceptionFilter,
    @inject(DI.IAppAssembly) private readonly assembly: IAppAssembly,
  ) {
    super(exceptionFilter, () => new Apps(assembly));
  }

  protected override configureApps() {
    const work = createWorkAttempt(this.assembly);
    const subject = work.modules.rbac.subject;
    subject.configureProviderConnections(new ProviderConnections(work));
    subject.configureCustomerWorkWakeup((taskId) =>
      work.wakeCustomerWork(taskId),
    );
  }

  async resolveSubjectId(token: string): Promise<string> {
    return this.apps.resolveSubjectId(token);
  }
}
