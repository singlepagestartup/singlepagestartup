import "reflect-metadata";
import { inject, injectable } from "inversify";
import { DI, RESTController } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/execution/backend/repository/database";
import { RequestSignedInSubject } from "@sps/rbac/models/subject/backend/app/middlewares";
import { getHttpErrorType, parseJsonFormData } from "@sps/backend-utils";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { Service } from "../../service";
import { CronTick } from "../../../../../middlewares";
import { knowledgeIndexInputSchema } from "@sps/rbac/models/execution/sdk/model";

@injectable()
export class Controller extends RESTController<typeof Table.$inferSelect> {
  constructor(@inject(DI.IService) private readonly work: Service) {
    super(work);
    const rbac = work.modules.rbac.subject;
    this.bindHttpRoutes(
      this.administrativeHttpRoutes([
        {
          method: "PATCH",
          path: "/admin-records/:uuid",
          administratorOnly: true,
          handler: this.modifyAdminRecord,
        },
        {
          method: "DELETE",
          path: "/admin-records/:uuid",
          administratorOnly: true,
          handler: this.modifyAdminRecord,
        },
        {
          method: "POST",
          path: "/cron",
          middlewares: [new CronTick().init()],
          handler: (context) => this.cron(context),
        },
        {
          method: "POST",
          path: "/:id/knowledge-index",
          middlewares: [
            new RequestSignedInSubject().init({
              getSubjectId: (token) =>
                rbac.isAuthorizedService.getSubjectId(token),
              isAuthenticated: async (subjectId) =>
                Boolean(
                  (await rbac.authenticationMe({ subjectId }))?.authenticated,
                ),
            }),
          ],
          handler: (context) => this.queueIndex(context),
        },
      ]),
    );
  }

  private async modifyAdminRecord(context: Context) {
    try {
      const id = z.uuid().parse(context.req.param("uuid"));
      if (context.req.method === "DELETE") {
        return context.json({ data: await this.work.deleteAdminRecord(id) });
      }
      const body = await context.req.parseBody();
      const data = await this.work.updateAdminRecord(
        id,
        parseJsonFormData(body.data),
      );
      return context.json({ data });
    } catch (error) {
      if (error instanceof z.ZodError) {
        throw new HTTPException(422, {
          message: "Invalid execution ID or decision input",
        });
      }
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }

  private async cron(context: Context) {
    await Promise.all([
      this.work.consumePayments(),
      this.work.drainKnowledgeIndex(),
      this.work.modules.rbac.subject.messageDelivery.recover(),
      this.work.processTimers(),
      this.work.reconcile(),
      this.work.drain(),
    ]);
    return context.body(null, 204);
  }

  private async queueIndex(context: Context) {
    try {
      const actorId = z.uuid().parse(context.get("signedInSubjectId"));
      const scope = knowledgeIndexInputSchema.parse(
        await context.req.json().catch(() => null),
      );
      const data = await this.work.queueKnowledgeIndex(actorId, scope);
      return context.json({ data }, 202);
    } catch (error) {
      if (error instanceof z.ZodError) {
        throw new HTTPException(422, {
          message: "Validation error. Invalid maintenance scope",
        });
      }
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
