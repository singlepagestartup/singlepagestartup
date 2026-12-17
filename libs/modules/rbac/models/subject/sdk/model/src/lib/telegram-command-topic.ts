import { z } from "zod";

export const telegramCommandTopicUpdateSchema = z.object({
  botId: z.string().regex(/^[1-9]\d{0,19}$/),
  updateId: z.number().safe().int().nonnegative(),
  messageDate: z.number().safe().int().positive(),
});

export type ITelegramCommandTopicUpdate = z.infer<
  typeof telegramCommandTopicUpdateSchema
>;
