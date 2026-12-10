import "reflect-metadata";
import {
  DI,
  ModuleApp,
  recipientSockets,
  type IAppAssembly,
  type IExceptionFilter,
  type IModuleApp,
} from "@sps/shared-backend-api";
import { inject, injectable } from "inversify";
import { Apps } from "./apps";
import { createService as createExecution } from "@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap";
import { ProviderConnections } from "@sps/rbac/models/execution/backend/app/api/src/lib/service/singlepage/provider-connections";
import { MessageNotification } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/chat/message-notification";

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
    const work = createExecution(this.assembly);
    const subject = work.modules.rbac.subject;
    const chatNotifications = new MessageNotification(subject);
    recipientSockets.configureSubscription((subjectId) =>
      chatNotifications.resume(subjectId),
    );
    subject.modules.social.message.configureDelivery({
      created: (messageId) => subject.messageDelivery.publish(messageId),
      linked: (messageId) => subject.messageDelivery.linked(messageId),
    });
    subject.modules.social.chatsToThreads.configureLinked((threadId) =>
      subject.messageDelivery.threadLinked(threadId),
    );
    subject.messageDelivery.start();
    subject.configureProviderConnections(new ProviderConnections(work));
    subject.configureCustomerWorkWakeup((taskId) =>
      work.wakeCustomerWork(taskId),
    );
  }

  async resolveSubjectId(token: string): Promise<string> {
    return this.apps.resolveSubjectId(token);
  }
}
