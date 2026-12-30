import { z } from "zod";
export type {
  ITransactionPage,
  ITransactionResult,
  ITransactionPlan,
  ITransactionFact,
} from "@sps/billing/models/transaction/sdk/model";

const id = z.uuid().toLowerCase();
const amount = z
  .string()
  .regex(/^(0|[1-9]\d{0,25})(\.\d{1,18})?$/)
  .refine((value) => /[1-9]/.test(value));
const key = z.string().trim().min(1).max(160);
const eventAt = z.iso
  .datetime({ offset: true })
  .refine(
    (value) =>
      !value.startsWith("0000") &&
      !/\.\d{4}/.test(value) &&
      Number.isFinite(Date.parse(value)),
  );
const terms = {
  key,
  eventAt,
  direction: z.enum(["income", "expense"]),
  purpose: z.string().trim().min(1).max(500),
  currencyId: id,
  amount,
};
const part = { planId: id, amount, complete: z.boolean() };
export const transactionFindSchema = z.strictObject({
  timeZone: z
    .string()
    .min(1)
    .max(100)
    .refine((timeZone) => {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone });
        return true;
      } catch {
        return false;
      }
    }, "Invalid time zone")
    .optional(),
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).optional(),
  senderWalletId: id.optional(),
  state: z.literal("planned").optional(),
});
export const transactionCreateSchema = z.discriminatedUnion("state", [
  z
    .strictObject({
      ...terms,
      state: z.literal("planned"),
      transfer: z
        .strictObject({ senderWalletId: id, recipientWalletId: id })
        .optional(),
    })
    .refine(
      ({ transfer, direction, purpose }) =>
        !transfer ||
        (direction === "expense" &&
          transfer.senderWalletId !== transfer.recipientWalletId &&
          purpose.length <= 180 &&
          purpose !== "payout"),
      "Invalid planned transfer",
    ),
  z.strictObject({
    ...terms,
    state: z.literal("recorded"),
    allocations: z.array(z.strictObject(part)).max(100).optional(),
  }),
]);
export const transactionPlanCopySchema = z.strictObject({
  key,
  planId: id,
  eventAt,
});
export const transactionPlanCompleteSchema = z.strictObject({
  key,
  planId: id,
});
export const transactionPlanCancelSchema = z.strictObject({ key, planId: id });
export const transactionPlanFulfilSchema = z.strictObject({
  key,
  transactionId: id,
  ...part,
});
export const transactionFactCorrectSchema = z.strictObject({
  ...terms,
  factId: id,
  allocations: z
    .array(z.strictObject({ planId: id, amount }))
    .max(100)
    .optional(),
});
export const transactionFactMatchSchema = z.strictObject({
  key,
  factId: id,
  postedId: id,
});

export type ITransactionCreateInput = z.input<typeof transactionCreateSchema>;

export type ITransactionFactCorrectInput = z.input<
  typeof transactionFactCorrectSchema
>;

export type ITransactionFactMatchInput = z.input<
  typeof transactionFactMatchSchema
>;

export type ITransactionPlanCancelInput = z.input<
  typeof transactionPlanCancelSchema
>;

export type ITransactionPlanCompleteInput = z.input<
  typeof transactionPlanCompleteSchema
>;

export type ITransactionPlanCopyInput = z.input<
  typeof transactionPlanCopySchema
>;

export type ITransactionPlanFulfilInput = z.input<
  typeof transactionPlanFulfilSchema
>;
