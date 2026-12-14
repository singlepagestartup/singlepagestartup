import { z } from "zod";

export const publicationProductIntervals = ["week", "month", "year"] as const;
export type IPublicationProductInterval =
  (typeof publicationProductIntervals)[number];

const localized = (max: number) =>
  z.partialRecord(z.enum(["en", "ru"]), z.string().trim().max(max));

const id = z.uuid().transform((value) => value.toLowerCase());
const fields = {
  requestId: id,
  storeId: id,
  title: localized(160).refine((value) => Boolean(value.en || value.ru)),
  description: localized(2000).optional(),
  currencyId: id,
  amount: z
    .string()
    .max(26)
    .regex(/^(0|[1-9]\d*)(\.\d{1,8})?$/)
    .refine((value) => /[1-9]/.test(value)),
};

export const publicationProductCreateSchema = z.discriminatedUnion("type", [
  z.strictObject({ ...fields, type: z.literal("one_off") }),
  z.strictObject({
    ...fields,
    type: z.literal("subscription"),
    interval: z.enum(publicationProductIntervals),
  }),
]);

export type IPublicationProductCreateInput = z.input<
  typeof publicationProductCreateSchema
>;

export interface IPublicationProductPrice {
  currencyId: string;
  amount: string;
}

export interface IPublicationProduct {
  productId: string;
  slug: string;
  title: Record<string, string | undefined>;
  type: "one_off" | "subscription";
  interval?: IPublicationProductInterval;
  offerId: string;
  storeId: string;
  prices: IPublicationProductPrice[];
}

export interface IPublicationProductsContext {
  products: IPublicationProduct[];
  stores: {
    id: string;
    slug: string;
    title: Record<string, string | undefined>;
  }[];
  currencies: {
    id: string;
    slug: string;
    title: string;
    symbol: string;
    minorUnitDigits: number;
  }[];
}
