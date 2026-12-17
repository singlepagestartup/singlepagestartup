import { logger } from "@sps/backend-utils";
import { withConsistencyTransaction } from "@sps/shared-backend-api";
import { createHash } from "node:crypto";
import type {
  TNotificationProgress,
  TNotificationStatus,
} from "@sps/crm/models/request/backend/app/api/src/lib/service";
import type { IModel as ISubject } from "@sps/rbac/models/subject/sdk/model";
import type { SubjectServiceDependencies } from "../..";

interface ISubmission {
  requestId: string;
  storeId?: string;
  form: Record<string, unknown>;
  author: ISubject;
}

export class FormNotifications {
  constructor(
    private readonly subject: SubjectServiceDependencies<
      "notify" | "repository"
    >,
  ) {}

  async enqueue(
    input: ISubmission,
    progress: TNotificationProgress,
  ): Promise<{
    status: TNotificationStatus;
    retry?: TNotificationProgress;
  }> {
    const { repository } = this.subject;
    let recipients;
    try {
      recipients = await withConsistencyTransaction(repository.db, () =>
        this.recipients(input.storeId),
      );
    } catch {
      logger.warn({
        event: "crm.request.routing-failed",
        requestId: input.requestId,
      });
      return { status: "failed", retry: progress };
    }

    let status = progress.status;
    let failed = false;
    const completed = new Set(progress.completed);
    for (const { subjectId, template } of recipients) {
      const key = createHash("sha256")
        .update(JSON.stringify([subjectId, template.id]))
        .digest("hex");
      if (completed.has(key)) {
        continue;
      }
      try {
        // A savepoint keeps a failed queue write from aborting the Request
        // or leaving a partially linked Notification for the worker.
        const result = await withConsistencyTransaction(repository.db, () =>
          this.subject.notify({
            subjectId,
            data: {
              eventKey: `crm:form-request:${input.requestId}`,
              notification: {
                topic: { slug: "information" },
                template: { id: template.id },
                notification: {
                  title: template.title,
                  data: {
                    crm: { form: input.form },
                    rbac: { subject: input.author },
                  },
                },
              },
            },
          }),
        );
        if (result?.notificationService.notifications.length) {
          completed.add(key);
        }
        // A recipient may only have an Identity for the other channel.
        for (const notification of result?.notificationService.notifications ??
          []) {
          if (
            notification.status === "error" ||
            notification.status === "failed"
          ) {
            status = "failed";
          } else if (notification.status !== "sent" && status !== "failed") {
            status = "queued";
          } else {
            status ??= "sent";
          }
        }
      } catch {
        logger.warn({
          event: "crm.request.enqueue-failed",
          requestId: input.requestId,
          templateId: template.id,
        });
        failed = true;
      }
    }
    if (failed || !status) {
      return { status: "failed", retry: { completed: [...completed], status } };
    }
    return { status };
  }

  private async recipients(storeId?: string) {
    const templates = await this.subject.modules.notification.template.find({
      params: {
        filters: {
          and: [
            {
              column: "variant",
              method: "inArray",
              value: [
                "generate-email-crm-form-request-created-admin",
                "generate-telegram-crm-form-request-created-admin",
              ],
            },
          ],
        },
        orderBy: { and: [{ column: "id", method: "asc" }] },
      },
    });
    const byVariant = new Map(
      templates.map((template) => [template.variant, template]),
    );
    const subjectIds = await this.subjectIds(storeId);
    return [...byVariant.values()].flatMap((template) =>
      subjectIds.map((subjectId) => ({ subjectId, template })),
    );
  }

  private async subjectIds(storeId?: string) {
    const { module } = this.subject;
    if (storeId) {
      const memberships = await module.subjectsToEcommerceModuleStores.find({
        params: {
          filters: {
            and: [
              {
                column: "ecommerceModuleStoreId",
                method: "eq",
                value: storeId,
              },
              {
                column: "variant",
                method: "inArray",
                value: ["owner", "crm-manager", "crm-manager-finance"],
              },
            ],
          },
        },
      });
      return [...new Set(memberships.map(({ subjectId }) => subjectId))];
    }
    const roles = await module.role.find({
      params: {
        filters: { and: [{ column: "slug", method: "eq", value: "admin" }] },
      },
    });
    if (!roles.length) {
      return [];
    }
    const links = await module.subjectsToRoles.find({
      params: {
        filters: {
          and: [
            {
              column: "roleId",
              method: "inArray",
              value: roles.map(({ id }) => id),
            },
          ],
        },
      },
    });
    return [...new Set(links.map(({ subjectId }) => subjectId))];
  }
}
