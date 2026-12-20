import "reflect-metadata";
import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import { Table } from "@sps/agent/models/agent/backend/repository/database";
import { Service } from "../../service";
import { Context } from "hono";
import { Handler as Dummy } from "../startup/dummy";
import { Handler as Cron } from "../startup/cron";
import { Handler as HostModulePageCache } from "../startup/page/cache";
import { Handler as HostModulePageIndexNow } from "../startup/page/indexnow";
import { RequestOperatorSecret } from "@sps/rbac/models/subject/backend/app/middlewares";
import { Handler as EcommerceModuleOrdersCheck } from "../startup/ecommerce-module/order/check";
import { Handler as EcommerceModuleOrdersDeleteCanceled } from "../startup/ecommerce-module/order/delete-canceled";
import { Handler as TelegramBot } from "../startup/telegram/bot";
import { Handler as TelegramCommands } from "../startup/telegram/commands";
import { Handler as BillingModulePaymentIntentsCheck } from "../startup/billing-module/payment-intent/check";
import { Handler as BillingModulePaymentIntentsDeleteFailed } from "../startup/billing-module/payment-intent/delete-failed";
import { Handler as BillingModuleInvoicesDeleteFailed } from "../startup/billing-module/invoice/delete-failed";
import { Handler as NotificationModuleTopicsSendAll } from "../startup/notification-module/topics/send-all";
import { Handler as BroadcastModuleMessageDeleteExpired } from "../startup/broadcast-module/message/delete-expied";
import { Handler as RbacModuleSubjectDeleteAnonymous } from "../startup/rbac-module/subject/delete-anonymous";
import { Handler as RbacModuleSubjectCheck } from "../startup/rbac-module/subject/check";
import { Handler as RbacModuleExecutionCheck } from "../startup/rbac-module/execution/check";
import { AgentRun, CronTick } from "../../../../../middlewares";

@injectable()
export class Controller extends RESTController<(typeof Table)["$inferSelect"]> {
  service: Service;

  constructor(@inject(DI.IService) service: Service) {
    super(service);
    this.service = service;

    const agentRun = new AgentRun(service).init();

    this.bindHttpRoutes(
      this.administrativeHttpRoutes([
        {
          method: "GET",
          path: "/",
          handler: this.find,
        },
        {
          method: "POST",
          path: "/cron",
          middlewares: [new CronTick().init()],
          handler: this.cron,
        },
        {
          method: "GET",
          path: "/count",
          handler: this.count,
        },
        {
          method: "GET",
          path: "/:uuid",
          handler: this.findById,
        },
        {
          method: "POST",
          path: "/",
          handler: this.create,
        },
        {
          method: "POST",
          path: "/dummy",
          middlewares: [agentRun],
          handler: this.dummy,
        },
        {
          method: "POST",
          path: "/ecommerce-module-orders-check",
          middlewares: [agentRun],
          handler: this.ecommerceModuleOrdersCheck,
        },
        {
          method: "PATCH",
          path: "/:uuid",
          handler: this.update,
        },
        {
          method: "DELETE",
          path: "/:uuid",
          handler: this.delete,
        },
        {
          method: "POST",
          path: "/host-module-page-cache",
          middlewares: [new RequestOperatorSecret().init(), agentRun],
          handler: this.hostModulePageCache,
        },
        {
          method: "POST",
          path: "/host-module-page-indexnow",
          middlewares: [new RequestOperatorSecret().init(), agentRun],
          handler: this.hostModulePageIndexNow,
        },
        {
          method: "POST",
          path: "/telegram-bot",
          middlewares: [agentRun],
          handler: this.telegramBot,
        },
        {
          method: "GET",
          path: "/telegram/commands",
          handler: this.telegramCommands,
        },
        {
          method: "POST",
          path: "/billing-module-payment-intents-check",
          middlewares: [agentRun],
          handler: this.billingModulePaymentIntentsCheck,
        },
        {
          method: "POST",
          path: "/notification-module-topics-send-all",
          middlewares: [agentRun],
          handler: this.notificationModuleTopicsSendAll,
        },
        {
          method: "POST",
          path: "/broadcast-module-messages-delete-expired",
          middlewares: [agentRun],
          handler: this.broadcastModuleMessageDeleteExpired,
        },
        {
          method: "POST",
          path: "/ecommerce-module-orders-delete-canceled",
          middlewares: [agentRun],
          handler: this.ecommerceModuleOrdersDeleteCanceled,
        },
        {
          method: "POST",
          path: "/billing-module-payment-intents-delete-failed",
          middlewares: [agentRun],
          handler: this.billingModulePaymentIntentsDeleteFailed,
        },
        {
          method: "POST",
          path: "/billing-module-invoices-delete-failed",
          middlewares: [agentRun],
          handler: this.billingModuleInvoicesDeleteFailed,
        },
        {
          method: "POST",
          path: "/rbac-module-subjects-delete-anonymous",
          middlewares: [agentRun],
          handler: this.rbacModuleSubjectDeleteAnonymous,
        },
        {
          method: "POST",
          path: "/rbac-module-subjects-check",
          middlewares: [agentRun],
          handler: this.rbacModuleSubjectCheck,
        },
        {
          method: "POST",
          path: "/rbac-module-executions-check",
          middlewares: [agentRun],
          handler: this.rbacModuleExecutionCheck,
        },
      ]),
    );
  }

  async dummy(c: Context, next: any): Promise<Response> {
    return new Dummy(this.service).execute(c, next);
  }

  async cron(c: Context, next: any): Promise<Response> {
    return new Cron(this.service).execute(c, next);
  }

  async ecommerceModuleOrdersCheck(c: Context, next: any): Promise<Response> {
    return new EcommerceModuleOrdersCheck(this.service).execute(c, next);
  }

  async hostModulePageCache(c: Context, next: any): Promise<Response> {
    return new HostModulePageCache(this.service).execute(c, next);
  }

  async hostModulePageIndexNow(c: Context): Promise<Response> {
    return new HostModulePageIndexNow(this.service).execute(c);
  }

  async telegramBot(c: Context, next: any): Promise<Response> {
    return new TelegramBot(this.service).execute(c, next);
  }

  async telegramCommands(c: Context): Promise<Response> {
    return new TelegramCommands(this.service).execute(c);
  }

  async billingModulePaymentIntentsCheck(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new BillingModulePaymentIntentsCheck(this.service).execute(c, next);
  }

  async notificationModuleTopicsSendAll(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new NotificationModuleTopicsSendAll(this.service).execute(c, next);
  }

  async broadcastModuleMessageDeleteExpired(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new BroadcastModuleMessageDeleteExpired(this.service).execute(
      c,
      next,
    );
  }

  async ecommerceModuleOrdersDeleteCanceled(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new EcommerceModuleOrdersDeleteCanceled(this.service).execute(
      c,
      next,
    );
  }

  async billingModulePaymentIntentsDeleteFailed(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new BillingModulePaymentIntentsDeleteFailed(this.service).execute(
      c,
      next,
    );
  }

  async billingModuleInvoicesDeleteFailed(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new BillingModuleInvoicesDeleteFailed(this.service).execute(c, next);
  }

  async rbacModuleSubjectDeleteAnonymous(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new RbacModuleSubjectDeleteAnonymous(this.service).execute(c, next);
  }

  async rbacModuleSubjectCheck(c: Context, next: any): Promise<Response> {
    return new RbacModuleSubjectCheck(this.service).execute(c, next);
  }

  async rbacModuleExecutionCheck(c: Context): Promise<Response> {
    return new RbacModuleExecutionCheck().execute(c);
  }
}
