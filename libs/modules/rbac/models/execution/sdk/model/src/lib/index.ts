import { z } from "zod";
import type { ISelectSchema } from "@sps/rbac/models/execution/backend/repository/database";

export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/rbac/models/execution/backend/repository/database";

export const route = "/api/rbac/executions";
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
