import { z } from "zod";
export type {
  IJournalPage,
  IJournalResult,
  IJournalPlan,
  IJournalFact,
} from "@sps/billing/models/transaction/sdk/model";

const id = z.uuid().toLowerCase();
const amount = z
  .string()
  .regex(/^(0|[1-9]\d{0,25})(\.\d{1,18})?$/)
  .refine((value) => /[1-9]/.test(value));
const key = z.string().trim().min(1).max(160);
const eventDate = z.iso.date().refine((day) => !day.startsWith("0000"));
const terms = {
  key,
  eventDate,
  direction: z.enum(["income", "expense"]),
  purpose: z.string().trim().min(1).max(500),
  currencyId: id,
  amount,
};
const part = { planId: id, amount, complete: z.boolean() };
export const journalFindSchema = z.strictObject({
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).optional(),
});
export const journalPlanCreateSchema = z.strictObject(terms);
export const journalFactCreateSchema = z.strictObject({
  ...terms,
  allocations: z.array(z.strictObject(part)).max(100).optional(),
});
export const journalPlanCopySchema = z.strictObject({
  key,
  planId: id,
  eventDate,
});
export const journalPlanCompleteSchema = z.strictObject({ key, planId: id });
export const journalPlanCancelSchema = z.strictObject({ key, planId: id });
export const journalPlanFulfilSchema = z.strictObject({
  key,
  transactionId: id,
  ...part,
});
export const journalFactCorrectSchema = z.strictObject({
  ...terms,
  factId: id,
  allocations: z
    .array(z.strictObject({ planId: id, amount }))
    .max(100)
    .optional(),
});
export const journalFactMatchSchema = z.strictObject({
  key,
  factId: id,
  postedId: id,
});
