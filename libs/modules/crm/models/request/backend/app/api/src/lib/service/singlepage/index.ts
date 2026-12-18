import { createModules } from "@sps/crm/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  CRUDService,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  insertSchema,
  Table,
} from "@sps/crm/models/request/backend/repository/database";
import { z } from "zod";
import type { Repository } from "../../repository";

type Request = typeof Table.$inferSelect;
export type TNotificationStatus = "queued" | "sent" | "failed";
const notificationProgress = z.object({
  completed: z.array(z.string()),
  status: z.enum(["queued", "sent", "failed"]).optional(),
});
export type TNotificationProgress = z.infer<typeof notificationProgress>;

@injectable()
@injectFromBase()
export class Service extends CRUDService<Request> {
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  private owner() {
    return this.repository as Repository;
  }
  withTransaction(db: Repository["db"]): this {
    const repository = Object.assign(
      Object.create(Object.getPrototypeOf(this.repository)),
      this.repository,
      { db },
    );
    return Object.assign(Object.create(Object.getPrototypeOf(this)), this, {
      repository,
    });
  }
  async findSubmission(props: {
    key: string;
    digest: string;
  }): Promise<Request | undefined> {
    const rows = await this.find({
      params: {
        filters: {
          and: [
            {
              column: "payload->>submissionKey",
              method: "eq",
              value: props.key,
            },
          ],
        },
      },
    });
    if (rows.length > 1) {
      throw new Error(
        "Internal error. Multiple CRM Requests share a submission key",
      );
    }
    const row = rows[0];
    if (row && row.payload?.submissionDigest !== props.digest) {
      throw new Error(
        "Conflict error. Submission ID was already used with different values",
      );
    }
    return row;
  }
  async scheduleSubmissionNotifications(
    props: { key: string; digest: string },
    schedule: (
      request: Request,
      progress: TNotificationProgress,
    ) => Promise<{
      status: TNotificationStatus;
      retry?: TNotificationProgress;
    }>,
  ): Promise<Request> {
    return withConsistencyTransaction(this.owner().db, async () => {
      await this.owner().lockSubmission(props.key);
      const current = await this.findSubmission(props);
      if (!current) {
        throw new Error("Not Found error. CRM submission was not found");
      }
      if (!current.payload?.notificationRetry) {
        return current;
      }
      const progress = notificationProgress.parse(
        current.payload.notificationRetry,
      );
      const outcome = await schedule(current, progress);
      const payload = insertSchema.shape.payload.parse({
        ...current.payload,
        notificationStatus: outcome.status,
        notificationRetry: outcome.retry,
      });
      const saved = await this.update({
        id: current.id,
        data: { ...current, payload },
      });
      if (!saved) {
        throw new Error("Not Found error. CRM submission was not found");
      }
      return saved;
    });
  }
}
