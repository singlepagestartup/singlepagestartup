import "reflect-metadata";
import {
  DI,
  ModuleApp,
  type IAppAssembly,
  type IExceptionFilter,
} from "@sps/shared-backend-api";
import { inject, injectable } from "inversify";
import { Apps } from "./apps";
import { createService } from "@sps/agent/models/agent/backend/app/api/src/lib/bootstrap";
import { TelegramMessage } from "@sps/agent/models/agent/backend/app/api/src/lib/service/singlepage/telegram-message";

@injectable()
export class App extends ModuleApp<Apps> {
  constructor(
    @inject(DI.IExceptionFilter) exceptionFilter: IExceptionFilter,
    @inject(DI.IAppAssembly) private readonly assembly: IAppAssembly,
  ) {
    super(exceptionFilter, () => new Apps(assembly));
  }

  protected override configureApps() {
    const agent = createService(this.assembly);
    const handler = new TelegramMessage(agent);
    agent.modules.rbac.subject.telegramButtons.configure({
      accepts: (scope) => agent.acceptsTelegramButton(scope),
      run: (scope, action, token, check) =>
        handler.handleButton(scope, action, token, check),
    });
    agent.modules.rbac.subject.messageDelivery.configureTelegramMessage(
      (subjectId, messageId) => handler.handle(subjectId, messageId),
      (messageId, senderId, token) =>
        handler.handleRequest(messageId, senderId, token),
    );
  }
}
