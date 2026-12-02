import "reflect-metadata";
import {
  DI,
  ModuleApp,
  type IAppAssembly,
  type IExceptionFilter,
} from "@sps/shared-backend-api";
import { inject, injectable } from "inversify";
import { createService } from "@sps/agent/models/work-attempt/backend/app/api/src/lib/bootstrap";
import { ProviderConnections } from "@sps/agent/models/work-attempt/backend/app/api/src/lib/service/singlepage/provider-connections";
import { Apps } from "./apps";

@injectable()
export class App extends ModuleApp<Apps> {
  constructor(
    @inject(DI.IExceptionFilter) exceptionFilter: IExceptionFilter,
    @inject(DI.IAppAssembly) private readonly assembly: IAppAssembly,
  ) {
    super(exceptionFilter, () => new Apps(assembly));
  }

  protected override configureApps() {
    const work = createService(this.assembly);
    const subject = work.modules.rbac.subject;
    subject.configureProviderConnections(new ProviderConnections(work));
    subject.configureCustomerWorkWakeup((taskId) =>
      work.wakeCustomerWork(taskId),
    );
  }
}
