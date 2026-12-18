import type { IRenderRequest } from "@sps/notification/models/template/sdk/model";
import { z } from "zod";

export const variant =
  "generate-email-ecommerce-order-status-changed-admin" as const;

export const orderNotificationSchema = z.object({
  comment: z.string().nullish(),
  ecommerce: z.object({
    order: z.object({
      id: z.string().min(1),
      status: z.string().min(1),
      comment: z.string().nullish(),
      checkoutAttributesByCurrency: z.object({
        amount: z.number(),
        exactAmount: z
          .string()
          .regex(/^-?\d+(?:\.\d+)?$/)
          .optional(),
      }),
      ordersToBillingModuleCurrencies: z.array(
        z.object({
          billingModuleCurrency: z.object({ symbol: z.string() }).nullish(),
        }),
      ),
      ordersToProducts: z.array(
        z.object({
          id: z.string(),
          product: z.object({
            title: z.record(z.string(), z.string()).nullish(),
            slug: z.string().optional(),
          }),
        }),
      ),
    }),
  }),
});

export interface IComponentProps extends IRenderRequest {
  variant: typeof variant;
}

export interface IComponentPropsExtended extends IComponentProps {
  data: z.infer<typeof orderNotificationSchema>;
}
