import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  type NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

import { z } from "zod";
import type { ISelectSchema } from "@sps/rbac/models/execution/backend/repository/database";

export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/rbac/models/execution/backend/repository/database";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
export const route = "/api/rbac/executions";
export * from "./variants";
export const adminRecordsRoute = `${route}/admin-records`;

export function isTerminalExecution(record: Pick<ISelectSchema, "state">) {
  return ["delivered", "failed", "stale"].includes(record.state);
}

export function canUpdateAdminRecord(
  record: Pick<ISelectSchema, "state" | "capability" | "stepKey">,
) {
  return (
    isTerminalExecution(record) &&
    record.capability === "decision" &&
    (record.stepKey === "stage-check" ||
      record.stepKey.endsWith(":stage-check"))
  );
}

const messages = z.array(
  z.strictObject({
    role: z.enum(["system", "user", "assistant"]),
    content: z.string(),
  }),
);

export const adminRecordUpdateSchema = z.strictObject({
  decisionInput: z.union([
    messages,
    z.strictObject({
      model: z.string(),
      input: messages,
      questions: z.array(
        z.strictObject({
          type: z.literal("choice"),
          name: z.string(),
          instructions: z.string(),
          choices: z.array(
            z.strictObject({ value: z.string(), description: z.string() }),
          ),
        }),
      ),
    }),
    z.null(),
  ]),
});

export const cronRoute = `${route}/cron`;
export function knowledgeIndexRoute(subjectId: string) {
  return `${route}/${encodeURIComponent(subjectId)}/knowledge-index`;
}

export const knowledgeIndexInputSchema = z
  .object({ storeId: z.uuid(), taskId: z.uuid() })
  .strict();
export type IKnowledgeIndexInput = z.infer<typeof knowledgeIndexInputSchema>;

export interface IKnowledgeIndexResult {
  taskId: string;
  eventId: string;
}
