import { z } from "zod";

export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/rbac/models/work-attempt/backend/repository/database";

export const route = "/api/rbac/work-attempts";
export const adminRecordsRoute = `${route}/admin-records`;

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
