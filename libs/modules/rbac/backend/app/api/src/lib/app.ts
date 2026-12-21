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
import { route as subjectRoute } from "@sps/rbac/models/subject/sdk/model";
import {
  configureSubjectRecordAccess,
  createService as createSubject,
} from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import type { Service as ProtectedFile } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/protected-file";
import type { Service as RecordPermissionsMigration } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/record-permissions-migration";
import { RequestRecordCreation } from "@sps/rbac/models/subject/backend/app/middlewares";
import { Apps } from "./apps";
import { createService as createExecution } from "@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap";
import { ProviderConnections } from "@sps/rbac/models/execution/backend/app/api/src/lib/service/startup/provider-connections";
import { MessageNotification } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/social-module/chat/message-notification";
import { Service as ChatGrants } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/social-module/chat/grants";

export interface IApp extends IModuleApp<Apps> {
  dispatchAuthorizationRequest(url: URL, init: RequestInit): Promise<Response>;
  migrateRecordPermissions: RecordPermissionsMigration["execute"];
  convertChatPermissions: ChatGrants["convert"];
  convertPersonalFilePermissions: ProtectedFile["convertPersonalFile"];
  configureRecordAccess(): ReturnType<RequestRecordCreation["init"]>;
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

  // Dispatch the SDK request inside the outer Consistency context.
  readonly dispatchAuthorizationRequest = async (
    url: URL,
    init: RequestInit,
  ) => {
    if (url.pathname !== subjectRoute + "/authentication/is-authorized") {
      throw new Error(
        "Configuration error. Expected the Subject authorization route",
      );
    }
    return this.hono.request(
      url.pathname.slice("/api/rbac".length) + url.search,
      init,
    );
  };

  configureRecordAccess() {
    const subject = configureSubjectRecordAccess(this.assembly);
    return new RequestRecordCreation().init({
      authenticationMe: (props) => subject.authenticationMe(props),
      isAdmin: (id) => subject.isAdmin(id),
    });
  }

  migrateRecordPermissions(
    ...args: Parameters<RecordPermissionsMigration["execute"]>
  ) {
    return createSubject(this.assembly).recordPermissionsMigration.execute(
      ...args,
    );
  }

  convertChatPermissions(chatId: string, apply = false) {
    return new ChatGrants(createSubject(this.assembly)).convert(chatId, apply);
  }

  convertPersonalFilePermissions(fileId: string, apply = false) {
    return createSubject(this.assembly).protectedFile.convertPersonalFile(
      fileId,
      apply,
    );
  }

  async resolveSubjectId(token: string): Promise<string> {
    return this.apps.resolveSubjectId(token);
  }
}
