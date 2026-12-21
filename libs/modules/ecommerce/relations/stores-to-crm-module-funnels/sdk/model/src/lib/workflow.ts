import { z } from "zod";
import {
  funnelEditCommandsFor,
  saveFunnelSchema as configurationSchema,
  funnelKindSchema,
  pageInputSchema,
  type IFunnelConfiguration as IFunnel,
} from "@sps/crm/models/funnel/sdk/model";

export interface IStoreFunnel extends IFunnel {
  storeId: string;
  slug: string;
}
const scopedSchema = z.object({ storeId: z.uuid() });
export const getFunnelBySlugSchema = scopedSchema.extend({
  funnelSlug: z
    .string()
    .max(200)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .refine((slug) => slug !== "new"),
});
export const saveFunnelSchema = configurationSchema.extend({
  ...scopedSchema.shape,
  operationKey: z.string().trim().min(1).max(180).optional(),
});
export const funnelEditCommands = funnelEditCommandsFor(scopedSchema.shape);
export const funnelEditCommandSchema = z.discriminatedUnion(
  "kind",
  funnelEditCommands,
);
export type TFunnelEditCommand = z.input<typeof funnelEditCommandSchema>;
export const listFunnelsSchema = scopedSchema.extend({
  ...pageInputSchema.shape,
  offset: z.number().int().nonnegative().optional(),
  search: z.string().trim().max(180).optional(),
  kind: funnelKindSchema.optional(),
});
export const resolveFunnelSchema = scopedSchema.extend({
  kind: funnelKindSchema,
  formId: z.uuid().optional(),
});

export interface ISaveFunnel extends z.input<typeof saveFunnelSchema> {}
export interface IGetFunnelBySlug extends z.infer<
  typeof getFunnelBySlugSchema
> {}
export interface IListFunnels extends z.infer<typeof listFunnelsSchema> {}
export interface IResolveFunnel extends z.infer<typeof resolveFunnelSchema> {}
